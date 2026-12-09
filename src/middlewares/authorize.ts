import type { RequestHandler } from 'express';
import type { Role } from '../constants/permissions.js';
import { permissions } from '../constants/permissions.js';
import { AppError } from './error-handler.js';
import type { ApiRequest } from '../types/http.js';

export const authorize =
  (...allowed: Role[]): RequestHandler =>
  (req, _res, next) => {
    const user = (req as ApiRequest).user;
    if (!user) return next(new AppError(401, 'Authentication required'));
    if (user.role !== 'admin' && !allowed.includes(user.role))
      return next(new AppError(403, 'Insufficient permissions'));
    next();
  };

export const requirePermission =
  (permission: string): RequestHandler =>
  (req, _res, next) => {
    const user = (req as ApiRequest).user;
    if (!user) return next(new AppError(401, 'Authentication required'));
    if (
      user.role !== 'admin' &&
      !(permissions[user.role] as readonly string[]).includes(permission) &&
      !user.permissions.includes(permission)
    )
      return next(new AppError(403, 'Insufficient permissions'));
    next();
  };
