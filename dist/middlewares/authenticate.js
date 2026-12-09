import { jwtVerify } from 'jose';
import { env } from '../config/env.js';
import { AppError } from './error-handler.js';
import { User } from '../modules/users/user.model.js';
const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const allowedRoles = [
    'admin',
    'manager',
    'accountant',
    'staff',
];
export const authenticate = async (req, _res, next) => {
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
        if (typeof payload.sub !== 'string' ||
            typeof payload.iat !== 'number' ||
            typeof payload.tokenVersion !== 'number') {
            throw new AppError(401, 'Invalid access token');
        }
        // PostgreSQL PgModel query
        const accounts = await User.findOne({
            _id: payload.sub,
            active: true,
        })
            .select('role accountType weddingIds permissions tokenVersion')
            .exec();
        const account = accounts[0]?.toObject();
        if (!account) {
            throw new AppError(401, 'Account is unavailable');
        }
        const role = account.role;
        if (!allowedRoles.includes(role)) {
            throw new AppError(401, 'Account is unavailable');
        }
        if (payload.tokenVersion !== account.tokenVersion) {
            throw new AppError(401, 'Access token is no longer valid');
        }
        req.user = {
            id: String(account.id),
            role,
            accountType: account.accountType,
            weddingIds: Array.isArray(account.weddingIds)
                ? account.weddingIds.map(String)
                : [],
            permissions: Array.isArray(account.permissions)
                ? account.permissions
                : [],
        };
        next();
    }
    catch (error) {
        next(error instanceof AppError
            ? error
            : new AppError(401, 'Invalid or expired access token'));
    }
};
//# sourceMappingURL=authenticate.js.map