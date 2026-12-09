import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { AppError } from '../../middlewares/error-handler.js';
import { authService } from '../auth/auth.service.js';
import { User } from './user.model.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import type { ApiRequest } from '../../types/http.js';

export const usersController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const [data, total] = await Promise.all([
      User.find()
        .select('-passwordHash -passwordResetHash -passwordResetExpiresAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      User.countDocuments(),
    ]);
    sendSuccess(res, 200, 'Users retrieved', data, { page, limit, total });
  }),
  create: asyncHandler(async (req: Request, res: Response) => {
    const created = await authService.createUser(req.body);
    await writeAudit({
      userId: (req as ApiRequest).user!.id,
      action: 'create',
      module: 'users',
      recordId: created.id,
      newData: {
        name: created.name,
        email: created.email,
        role: created.role,
        weddingIds: created.weddingIds,
      },
    });
    sendSuccess(res, 201, 'User created', created);
  }),
  update: asyncHandler(async (req: Request, res: Response) => {
    const allowed = ['name', 'role', 'weddingIds', 'permissions'] as const;
    const update = Object.fromEntries(
      Object.entries(req.body).filter(([key]) =>
        (allowed as readonly string[]).includes(key),
      ),
    );
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, runValidators: true },
    ).select('-passwordHash -passwordResetHash -passwordResetExpiresAt');
    if (!user) throw new AppError(404, 'User not found');
    await writeAudit({
      userId: (req as ApiRequest).user!.id,
      action: 'update',
      module: 'users',
      recordId: user.id,
      newData: {
        name: user.name,
        role: user.role,
        weddingIds: user.weddingIds,
        permissions: user.permissions,
      },
    });
    sendSuccess(res, 200, 'User updated', user);
  }),
  setActive: (active: boolean) =>
    asyncHandler(async (req: Request, res: Response) => {
      const user = await User.findByIdAndUpdate(
        req.params.id,
        { $set: { active }, $inc: { tokenVersion: 1 } },
        { new: true },
      ).select('-passwordHash -passwordResetHash -passwordResetExpiresAt');
      if (!user) throw new AppError(404, 'User not found');
      await writeAudit({
        userId: (req as ApiRequest).user!.id,
        action: active ? 'activate' : 'suspend',
        module: 'users',
        recordId: user.id,
        newData: { active },
      });
      sendSuccess(res, 200, active ? 'User activated' : 'User suspended', user);
    }),
};
