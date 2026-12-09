import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import { authController } from './auth.controller.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  refreshSchema,
  resetPasswordSchema,
  registerWeddingOwnerSchema,
} from './auth.validation.js';
import rateLimit from 'express-rate-limit';
import { localizedMessage } from '../../utils/messages.js';
import type { ApiRequest } from '../../types/http.js';
const authLimiter = (limit: number) =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) =>
      res
        .status(429)
        .json({
          success: false,
          message: localizedMessage(
            (req as ApiRequest).context?.language,
            'rateLimited',
          ),
          errors: [],
          data: null,
        }),
  });

export const authRouter = Router();
authRouter.post(
  '/login',
  authLimiter(10),
  validate(loginSchema),
  authController.login,
);
authRouter.post(
  '/register-wedding-owner',
  authLimiter(3),
  validate(registerWeddingOwnerSchema),
  authController.registerWeddingOwner,
);
authRouter.post(
  '/forgot-password',
  authLimiter(5),
  validate(forgotPasswordSchema),
  authController.forgotPassword,
);
authRouter.post(
  '/reset-password',
  authLimiter(10),
  validate(resetPasswordSchema),
  authController.resetPassword,
);
authRouter.post('/refresh', validate(refreshSchema), authController.refresh);
authRouter.post(
  '/logout',
  authenticate,
  validate(refreshSchema),
  authController.logout,
);
authRouter.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  authController.changePassword,
);
authRouter.get('/me', authenticate, authController.me);
