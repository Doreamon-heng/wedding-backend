
import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { authService } from './auth.service.js';
import type { ApiRequest } from '../../types/http.js';
import { pool } from '../../config/database.js';
import { AppError } from '../../middlewares/error-handler.js';

export const authController = {
  registerWeddingOwner: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      201,
      'Wedding owner account created',
      await authService.registerWeddingOwner(req.body, req),
    ),
  ),

  login: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      200,
      'Login successful',
      await authService.login(req.body.email, req.body.password, req),
    ),
  ),

  refresh: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      200,
      'Token refreshed',
      await authService.refresh(req.body.refreshToken),
    ),
  ),

  logout: asyncHandler(async (req: Request, res: Response) => {
    const user = (req as ApiRequest).user!;

    await authService.logout(req.body.refreshToken, user.id, req);

    sendSuccess(res, 200, 'Logout successful', null);
  }),

  changePassword: asyncHandler(async (req: Request, res: Response) => {
    await authService.changePassword(
      (req as ApiRequest).user!.id,
      req.body.currentPassword,
      req.body.newPassword,
    );

    sendSuccess(res, 200, 'Password changed', null);
  }),

  forgotPassword: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      202,
      'If an active account exists, reset instructions will be sent',
      await authService.forgotPassword(req.body.email),
    ),
  ),

  resetPassword: asyncHandler(async (req: Request, res: Response) => {
    await authService.resetPassword(req.body.token, req.body.newPassword);

    sendSuccess(res, 200, 'Password reset successful', null);
  }),

  me: asyncHandler(async (req: Request, res: Response) => {
    const userId = (req as ApiRequest).user!.id;

    const result = await pool.query(
      'SELECT * FROM users WHERE id = $1 LIMIT 1',
      [userId],
    );

    const user = result.rows[0];

    if (!user) {
      throw new AppError(404, 'User not found');
    }

    const {
      passwordHash,
      passwordResetHash,
      passwordResetExpiresAt,
      password_hash,
      password_reset_hash,
      password_reset_expires_at,
      ...safeUser
    } = user;

    sendSuccess(res, 200, 'Current user', safeUser);
  }),
};
