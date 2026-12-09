import { permissions } from '../constants/permissions.js';
import { AppError } from './error-handler.js';
export const authorize = (...allowed) => (req, _res, next) => {
    const user = req.user;
    if (!user)
        return next(new AppError(401, 'Authentication required'));
    if (user.role !== 'admin' && !allowed.includes(user.role))
        return next(new AppError(403, 'Insufficient permissions'));
    next();
};
export const requirePermission = (permission) => (req, _res, next) => {
    const user = req.user;
    if (!user)
        return next(new AppError(401, 'Authentication required'));
    if (user.role !== 'admin' &&
        !permissions[user.role].includes(permission) &&
        !user.permissions.includes(permission))
        return next(new AppError(403, 'Insufficient permissions'));
    next();
};
//# sourceMappingURL=authorize.js.map