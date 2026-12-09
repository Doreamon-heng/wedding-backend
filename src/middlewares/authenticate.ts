import { jwtVerify } from 'jose';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { AppError } from './error-handler.js';
import type { ApiRequest } from '../types/http.js';
import type { Role } from '../constants/permissions.js';
import { User } from '../modules/users/user.model.js';

const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.header('authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) throw new AppError(401, 'Authentication required');
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ['HS256'],
      issuer: 'wedding-gift-api',
      audience: 'wedding-gift-client',
    });
    if (typeof payload.sub !== 'string' || typeof payload.iat !== 'number')
      throw new AppError(401, 'Invalid access token');
    const account = await User.findOne({
      _id: payload.sub,
      active: true,
    }).select('role accountType weddingIds permissions tokenVersion');
    if (
      !account ||
      !['admin', 'manager', 'accountant', 'staff'].includes(account.role)
    )
      throw new AppError(401, 'Account is unavailable');
    if (payload.tokenVersion !== account.tokenVersion)
      throw new AppError(401, 'Access token is no longer valid');
    (req as ApiRequest).user = {
      id: account.id,
      role: account.role as Role,
      accountType: account.accountType,
      weddingIds: account.weddingIds.map(String),
      permissions: account.permissions,
    };
    next();
  } catch (error) {
    next(
      error instanceof AppError
        ? error
        : new AppError(401, 'Invalid or expired access token'),
    );
  }
};
