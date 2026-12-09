import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { authService } from './auth.service.js';
import { User } from '../users/user.model.js';
import { AppError } from '../../middlewares/error-handler.js';
export const authController = {
    registerWeddingOwner: asyncHandler(async (req, res) => sendSuccess(res, 201, 'Wedding owner account created', await authService.registerWeddingOwner(req.body, req))),
    login: asyncHandler(async (req, res) => sendSuccess(res, 200, 'Login successful', await authService.login(req.body.email, req.body.password, req))),
    refresh: asyncHandler(async (req, res) => sendSuccess(res, 200, 'Token refreshed', await authService.refresh(req.body.refreshToken))),
    logout: asyncHandler(async (req, res) => { const user = req.user; await authService.logout(req.body.refreshToken, user.id, req); sendSuccess(res, 200, 'Logout successful', null); }),
    changePassword: asyncHandler(async (req, res) => { await authService.changePassword(req.user.id, req.body.currentPassword, req.body.newPassword); sendSuccess(res, 200, 'Password changed', null); }),
    forgotPassword: asyncHandler(async (req, res) => sendSuccess(res, 202, 'If an active account exists, reset instructions will be sent', await authService.forgotPassword(req.body.email))),
    resetPassword: asyncHandler(async (req, res) => { await authService.resetPassword(req.body.token, req.body.newPassword); sendSuccess(res, 200, 'Password reset successful', null); }),
    me: asyncHandler(async (req, res) => {
        const user = await User.findById(req.user.id).select('-passwordHash -passwordResetHash -passwordResetExpiresAt');
        if (!user)
            throw new AppError(404, 'User not found');
        sendSuccess(res, 200, 'Current user', user);
    }),
};
//# sourceMappingURL=auth.controller.js.map