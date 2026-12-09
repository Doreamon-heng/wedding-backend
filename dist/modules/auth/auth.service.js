import argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { SignJWT } from 'jose';
import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/error-handler.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import { userRepository } from '../users/user.repository.js';
import { User } from '../users/user.model.js';
import { RefreshToken } from './refresh-token.model.js';
import nodemailer from 'nodemailer';
import { logger } from '../../config/logger.js';
const key = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
const digest = (value) => createHash('sha256').update(value).digest('hex');
async function issueTokens(user) {
    const now = Math.floor(Date.now() / 1000);
    const accessToken = await new SignJWT({
        role: user.role,
        weddings: user.weddingIds.map(String),
        tokenVersion: user.tokenVersion,
    })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setIssuer('wedding-gift-api')
        .setAudience('wedding-gift-client')
        .setIssuedAt(now)
        .setExpirationTime(now + env.ACCESS_TOKEN_TTL_SECONDS)
        .sign(key);
    const refreshToken = randomBytes(48).toString('base64url');
    await RefreshToken.create({
        userId: user.id,
        tokenHash: digest(refreshToken),
        expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
    });
    return {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    };
}
export const authService = {
    async login(email, password, req) {
        const user = await userRepository.findByEmail(email);
        if (!user ||
            !user.active ||
            !(await argon2.verify(user.passwordHash, password)))
            throw new AppError(401, 'Invalid email or password');
        user.lastLoginAt = new Date();
        await user.save();
        const tokens = await issueTokens({
            id: user.id,
            role: user.role,
            weddingIds: user.weddingIds,
            tokenVersion: user.tokenVersion,
        });
        await writeAudit({ userId: user.id, action: 'login', module: 'auth', req });
        return {
            ...tokens,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                accountType: user.accountType,
                weddingIds: user.weddingIds,
            },
        };
    },
    async registerWeddingOwner(input, req) {
        const passwordHash = await argon2.hash(input.password, {
            type: argon2.argon2id,
        });
        let user;
        try {
            user = new User({
                name: input.email.split('@')[0] || 'Wedding Owner',
                email: input.email.toLowerCase(),
                phone: input.phone,
                passwordHash,
                role: 'staff',
                accountType: 'weddingOwner',
                weddingIds: [],
            });
            await user.save();
        }
        catch (error) {
            if (typeof error === 'object' &&
                error !== null &&
                'code' in error &&
                error.code === 11000)
                throw new AppError(409, 'An account with this email already exists');
            throw error;
        }
        await writeAudit({
            userId: user.id,
            action: 'self_register_wedding_owner',
            module: 'auth',
            recordId: user.id,
            newData: { accountId: user.id, accountType: user.accountType },
            req,
        });
        const tokens = await issueTokens({
            id: user.id,
            role: user.role,
            weddingIds: user.weddingIds,
            tokenVersion: user.tokenVersion,
        });
        return {
            ...tokens,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                role: user.role,
                accountType: user.accountType,
                weddingIds: user.weddingIds,
            },
        };
    },
    async refresh(rawToken) {
        const current = await RefreshToken.findOne({ tokenHash: digest(rawToken) });
        if (!current || current.expiresAt <= new Date())
            throw new AppError(401, 'Invalid or expired refresh token');
        if (current.revokedAt) {
            await RefreshToken.updateMany({ userId: current.userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
            await User.updateOne({ _id: current.userId }, { $inc: { tokenVersion: 1 } });
            throw new AppError(401, 'Refresh token reuse detected; sign in again');
        }
        const user = await User.findOne({ _id: current.userId, active: true });
        if (!user)
            throw new AppError(401, 'Account is unavailable');
        const session = await mongoose.startSession();
        let tokens;
        let replayDetected = false;
        try {
            await session.withTransaction(async () => {
                const claimed = await RefreshToken.findOneAndUpdate({ _id: current._id, revokedAt: null }, { $set: { revokedAt: new Date() } }, { new: true, session });
                if (!claimed) {
                    await RefreshToken.updateMany({ userId: current.userId, revokedAt: null }, { $set: { revokedAt: new Date() } }, { session });
                    await User.updateOne({ _id: current.userId }, { $inc: { tokenVersion: 1 } }, { session });
                    replayDetected = true;
                    return;
                }
                const now = Math.floor(Date.now() / 1000);
                const accessToken = await new SignJWT({
                    role: user.role,
                    weddings: user.weddingIds.map(String),
                    tokenVersion: user.tokenVersion,
                })
                    .setProtectedHeader({ alg: 'HS256' })
                    .setSubject(user.id)
                    .setIssuer('wedding-gift-api')
                    .setAudience('wedding-gift-client')
                    .setIssuedAt(now)
                    .setExpirationTime(now + env.ACCESS_TOKEN_TTL_SECONDS)
                    .sign(key);
                const nextRefresh = randomBytes(48).toString('base64url');
                const [rotated] = await RefreshToken.create([
                    {
                        userId: user.id,
                        tokenHash: digest(nextRefresh),
                        expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
                    },
                ], { session });
                await RefreshToken.updateOne({ _id: claimed._id }, { $set: { replacedBy: rotated._id } }, { session });
                tokens = {
                    accessToken,
                    refreshToken: nextRefresh,
                    tokenType: 'Bearer',
                    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
                };
            });
        }
        finally {
            await session.endSession();
        }
        if (replayDetected)
            throw new AppError(401, 'Refresh token reuse detected; sign in again');
        return tokens;
    },
    async logout(rawToken, userId, req) {
        if (rawToken)
            await RefreshToken.updateOne({ tokenHash: digest(rawToken), userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
        await writeAudit({ userId, action: 'logout', module: 'auth', req });
    },
    async changePassword(userId, currentPassword, newPassword) {
        const user = await User.findById(userId).select('+passwordHash');
        if (!user || !(await argon2.verify(user.passwordHash, currentPassword)))
            throw new AppError(400, 'Current password is incorrect');
        user.passwordHash = await argon2.hash(newPassword, {
            type: argon2.argon2id,
        });
        user.passwordChangedAt = new Date();
        user.tokenVersion += 1;
        await user.save();
        await RefreshToken.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    },
    async forgotPassword(email) {
        const generic = {
            message: 'If an active account exists, password reset instructions will be sent.',
        };
        if (!env.SMTP_HOST || !env.MAIL_FROM || !env.PASSWORD_RESET_URL)
            throw new AppError(503, 'Password reset delivery is not configured');
        const user = await User.findOne({
            email: email.toLowerCase(),
            active: true,
        }).select('+passwordResetHash +passwordResetExpiresAt');
        if (!user)
            return generic;
        const token = randomBytes(32).toString('base64url');
        user.passwordResetHash = digest(token);
        user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60_000);
        await user.save();
        const transporter = nodemailer.createTransport({
            host: env.SMTP_HOST,
            port: env.SMTP_PORT,
            secure: env.SMTP_SECURE === 'true',
            ...(env.SMTP_USER && env.SMTP_PASSWORD
                ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
                : {}),
        });
        const url = new URL(env.PASSWORD_RESET_URL);
        url.searchParams.set('token', token);
        try {
            await transporter.sendMail({
                from: env.MAIL_FROM,
                to: user.email,
                subject: 'Reset your Wedding Gift API password',
                text: `Use this link to reset your password. It expires in 30 minutes: ${url.toString()}`,
            });
        }
        catch (error) {
            logger.warn({ err: error }, 'Password reset email could not be delivered');
        }
        return generic;
    },
    async resetPassword(token, newPassword) {
        const user = await User.findOne({
            passwordResetHash: digest(token),
            passwordResetExpiresAt: { $gt: new Date() },
            active: true,
        }).select('+passwordHash +passwordResetHash +passwordResetExpiresAt');
        if (!user)
            throw new AppError(400, 'Password reset token is invalid or expired');
        const passwordHash = await argon2.hash(newPassword, {
            type: argon2.argon2id,
        });
        const changedAt = new Date();
        const update = await User.updateOne({
            _id: user.id,
            passwordResetHash: digest(token),
            passwordResetExpiresAt: { $gt: changedAt },
        }, {
            $set: {
                passwordHash,
                passwordChangedAt: changedAt,
                passwordResetHash: null,
                passwordResetExpiresAt: null,
            },
            $inc: { tokenVersion: 1 },
        });
        if (update.modifiedCount !== 1)
            throw new AppError(400, 'Password reset token is invalid or expired');
        await RefreshToken.updateMany({ userId: user.id, revokedAt: null }, { $set: { revokedAt: changedAt } });
        await writeAudit({
            userId: user.id,
            action: 'password_reset',
            module: 'auth',
        });
    },
    async createUser(input) {
        const passwordHash = await argon2.hash(input.password, {
            type: argon2.argon2id,
        });
        const user = await userRepository.create({
            name: input.name,
            email: input.email.toLowerCase(),
            passwordHash,
            role: input.role,
            weddingIds: input.weddingIds,
        });
        return {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            weddingIds: user.weddingIds,
        };
    },
};
//# sourceMappingURL=auth.service.js.map