
import type { Request, Response } from 'express';

import { pool } from '../../config/database.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { AppError } from '../../middlewares/error-handler.js';
import { authService } from '../auth/auth.service.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import type { ApiRequest } from '../../types/http.js';

type UserRow = {
  id: string;
  data: Record<string, unknown>;
  created_at: Date | string;
  updated_at: Date | string | null;
};

type UserResponse = Record<string, unknown> & {
  id: string;
  _id: string;
};

const hiddenFields = [
  'passwordHash',
  'passwordResetHash',
  'passwordResetExpiresAt',
];

function mapUser(row: UserRow): UserResponse {
  const user = {
    ...row.data,
    id: row.id,
    _id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  } as UserResponse;

  for (const field of hiddenFields) {
    delete user[field];
  }

  return user;
}

export const usersController = {
  // GET /users
  list: asyncHandler(async (req: Request, res: Response) => {
    const page = Math.max(1, Number(req.query.page) || 1);

    const limit = Math.min(
      100,
      Math.max(1, Number(req.query.limit) || 25),
    );

    const offset = (page - 1) * limit;

    const [usersResult, countResult] = await Promise.all([
      pool.query<UserRow>(
        `
          SELECT id, data, created_at, updated_at
          FROM users
          ORDER BY created_at DESC
          LIMIT $1 OFFSET $2
        `,
        [limit, offset],
      ),

      pool.query<{ total: string }>(
        `
          SELECT COUNT(*) AS total
          FROM users
        `,
      ),
    ]);

    const data = usersResult.rows.map(mapUser);
    const total = Number(countResult.rows[0]?.total ?? 0);

    sendSuccess(res, 200, 'Users retrieved', data, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  }),

  // POST /users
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

  // PATCH /users/:id
  update: asyncHandler(async (req: Request, res: Response) => {
    const allowedFields = [
      'name',
      'role',
      'weddingIds',
      'permissions',
    ] as const;

    const update = Object.fromEntries(
      Object.entries(req.body).filter(([key]) =>
        (allowedFields as readonly string[]).includes(key),
      ),
    );

    if (Object.keys(update).length === 0) {
      throw new AppError(400, 'No valid fields provided for update');
    }

    const result = await pool.query<UserRow>(
      `
        UPDATE users
        SET
          data = data || $1::jsonb,
          updated_at = NOW(),
          version = version + 1
        WHERE id = $2
        RETURNING id, data, created_at, updated_at
      `,
      [JSON.stringify(update), req.params.id],
    );

    const row = result.rows[0];

    if (!row) {
      throw new AppError(404, 'User not found');
    }

    const user = mapUser(row);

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

  // PATCH /users/:id/activate
  // PATCH /users/:id/suspend
  setActive: (active: boolean) =>
    asyncHandler(async (req: Request, res: Response) => {
      const result = await pool.query<UserRow>(
        `
          UPDATE users
          SET
            data = jsonb_set(
              jsonb_set(
                data,
                '{active}',
                to_jsonb($1::boolean),
                true
              ),
              '{tokenVersion}',
              to_jsonb(
                COALESCE((data->>'tokenVersion')::integer, 0) + 1
              ),
              true
            ),
            updated_at = NOW(),
            version = version + 1
          WHERE id = $2
          RETURNING id, data, created_at, updated_at
        `,
        [active, req.params.id],
      );

      const row = result.rows[0];

      if (!row) {
        throw new AppError(404, 'User not found');
      }

      const user = mapUser(row);

      await writeAudit({
        userId: (req as ApiRequest).user!.id,
        action: active ? 'activate' : 'suspend',
        module: 'users',
        recordId: user.id,
        newData: { active },
      });

      sendSuccess(
        res,
        200,
        active ? 'User activated' : 'User suspended',
        user,
      );
    }),
};
