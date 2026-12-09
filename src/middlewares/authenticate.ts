
import { jwtVerify } from 'jose';
import type { RequestHandler } from 'express';

import { env } from '../config/env.js';
import { AppError } from './error-handler.js';
import type { ApiRequest } from '../types/http.js';
import type { Role } from '../constants/permissions.js';
import { User } from '../modules/users/user.model.js';

const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

const allowedRoles: Role[] = [
  'admin',
  'manager',
  'accountant',
  'staff',
];

export const authenticate: RequestHandler = async (
  req,
  _res,
  next,
) => {
  try {
    const authorization = req.header('authorization');

    if (!authorization?.match(/^Bearer\s+/i)) {
      throw new AppError(401, 'Authentication required');
    }

    const token = authorization.replace(/^Bearer\s+/i, '').trim();

    if (!token) {
      throw new AppError(401, 'Authentication required');
    }

    const { payload } = await jwtVerify(token, secret, {
      algorithms: ['HS256'],
      issuer: 'wedding-gift-api',
      audience: 'wedding-gift-client',
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.iat !== 'number' ||
      typeof payload.tokenVersion !== 'number'
    ) {
      throw new AppError(401, 'Invalid access token');
    }

    // PostgreSQL PgModel query
    const accounts = await User.findOne({
      _id: payload.sub,
      active: true,
    })
      .select(
        'role accountType weddingIds permissions tokenVersion',
      )
      .exec();

    const account = accounts[0]?.toObject();

    if (!account) {
      throw new AppError(401, 'Account is unavailable');
    }

    const role = account.role as Role;

    if (!allowedRoles.includes(role)) {
      throw new AppError(401, 'Account is unavailable');
    }

    if (payload.tokenVersion !== account.tokenVersion) {
      throw new AppError(401, 'Access token is no longer valid');
    }

    (req as ApiRequest).user = {
      id: String(account.id),
      role,
      accountType: account.accountType as 'system' | 'weddingOwner',
      weddingIds: Array.isArray(account.weddingIds)
        ? account.weddingIds.map(String)
        : [],
      permissions: Array.isArray(account.permissions)
        ? account.permissions as string[]
        : [],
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
