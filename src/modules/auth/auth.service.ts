
import argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import type { PoolClient, QueryResultRow } from 'pg';
import type { Request } from 'express';
import nodemailer from 'nodemailer';

import { pool } from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middlewares/error-handler.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import { userRepository } from '../users/user.repository.js';

type UserData = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role: string;
  accountType: 'system' | 'weddingOwner';
  weddingIds: string[];
  active: boolean;
  permissions?: string[];
  passwordChangedAt?: string | Date;
  tokenVersion: number;
  lastLoginAt?: string | Date | null;
  passwordResetHash?: string | null;
  passwordResetExpiresAt?: string | Date | null;
};

type RefreshData = {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string | Date;
  revokedAt: string | Date | null;
  replacedBy: string | null;
};

type StoredRow = QueryResultRow & {
  id: string;
  data: Record<string, unknown>;
};

const jwtKey = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

const digest = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

const asDate = (value: string | Date): Date =>
  value instanceof Date ? value : new Date(value);

function mapUser(row: StoredRow | undefined): UserData | null {
  if (!row) return null;

  return {
    ...row.data,
    id: row.id,
  } as UserData;
}

function mapRefresh(row: StoredRow | undefined): RefreshData | null {
  if (!row) return null;

  return {
    ...row.data,
    id: row.id,
  } as RefreshData;
}

async function createRefreshToken(
  userId: string,
  client: PoolClient = pool as unknown as PoolClient,
): Promise<{ rawToken: string; id: string }> {
  const id = randomUUID();
  const rawToken = randomBytes(48).toString('base64url');
  const expiresAt = new Date(
    Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
  );

  const data = {
    userId,
    tokenHash: digest(rawToken),
    expiresAt: expiresAt.toISOString(),
    revokedAt: null,
    replacedBy: null,
  };

  await client.query(
    `INSERT INTO refresh_tokens
       (id, user_id, token_hash, data, version, created_at, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, 0, NOW(), NOW())`,
    [id, userId, data.tokenHash, JSON.stringify(data)],
  );

  return { rawToken, id };
}

async function createAccessToken(user: UserData): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({
    role: user.role,
    weddings: (user.weddingIds ?? []).map(String),
    tokenVersion: user.tokenVersion,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer('wedding-gift-api')
    .setAudience('wedding-gift-client')
    .setIssuedAt(now)
    .setExpirationTime(now + env.ACCESS_TOKEN_TTL_SECONDS)
    .sign(jwtKey);
}

async function issueTokens(user: UserData) {
  const accessToken = await createAccessToken(user);
  const refresh = await createRefreshToken(user.id);

  return {
    accessToken,
    refreshToken: refresh.rawToken,
    tokenType: 'Bearer',
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  };
}

async function revokeUserRefreshTokens(
  userId: string,
  client: PoolClient = pool as unknown as PoolClient,
  revokedAt = new Date(),
): Promise<void> {
  await client.query(
    `UPDATE refresh_tokens
     SET data = data || $1::jsonb,
         updated_at = NOW()
     WHERE user_id = $2
       AND data->>'revokedAt' IS NULL`,
    [
      JSON.stringify({ revokedAt: revokedAt.toISOString() }),
      userId,
    ],
  );
}

async function updateUserData(
  userId: string,
  values: Record<string, unknown>,
  client: PoolClient = pool as unknown as PoolClient,
): Promise<void> {
  const result = await client.query(
    `UPDATE users
     SET data = data || $1::jsonb,
         updated_at = NOW(),
         version = version + 1
     WHERE id = $2`,
    [JSON.stringify(values), userId],
  );

  if (result.rowCount !== 1) {
    throw new AppError(404, 'User not found');
  }
}

export const authService = {
  async login(email: string, password: string, req: Request) {
    const user = await userRepository.findByEmail(email);

    if (
      !user ||
      !user.active ||
      !(await argon2.verify(user.passwordHash, password))
    ) {
      throw new AppError(401, 'Invalid email or password');
    }

    const lastLoginAt = new Date();

    await updateUserData(user.id, {
      lastLoginAt: lastLoginAt.toISOString(),
    });

    user.lastLoginAt = lastLoginAt;

    const tokens = await issueTokens(user);

    await writeAudit({
      userId: user.id,
      action: 'login',
      module: 'auth',
      req,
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

  async registerWeddingOwner(
    input: { email: string; password: string; phone: string },
    req: Request,
  ) {
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    });

    let user: UserData;

    try {
      user = await userRepository.create({
        name: input.email.split('@')[0] || 'Wedding Owner',
        email: input.email,
        phone: input.phone,
        passwordHash,
        role: 'staff',
        accountType: 'weddingOwner',
        weddingIds: [],
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === '23505'
      ) {
        throw new AppError(409, 'An account with this email already exists');
      }

      throw error;
    }

    await writeAudit({
      userId: user.id,
      action: 'self_register_wedding_owner',
      module: 'auth',
      recordId: user.id,
      newData: {
        accountId: user.id,
        accountType: user.accountType,
      },
      req,
    });

    const tokens = await issueTokens(user);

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

  async refresh(rawToken: string) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query<StoredRow>(
        `SELECT id, data
         FROM refresh_tokens
         WHERE token_hash = $1
         FOR UPDATE`,
        [digest(rawToken)],
      );

      const current = mapRefresh(result.rows[0]);

      if (!current || asDate(current.expiresAt) <= new Date()) {
        await client.query('ROLLBACK');
        throw new AppError(401, 'Invalid or expired refresh token');
      }

      if (current.revokedAt) {
        await revokeUserRefreshTokens(current.userId, client);

        await client.query(
          `UPDATE users
           SET data = jsonb_set(
             data,
             '{tokenVersion}',
             to_jsonb(COALESCE((data->>'tokenVersion')::int, 0) + 1)
           ),
           version = version + 1,
           updated_at = NOW()
           WHERE id = $1`,
          [current.userId],
        );

        await client.query('COMMIT');

        throw new AppError(
          401,
          'Refresh token reuse detected; sign in again',
        );
      }

      const userResult = await client.query<StoredRow>(
        `SELECT id, data
         FROM users
         WHERE id = $1
         FOR UPDATE`,
        [current.userId],
      );

      const user = mapUser(userResult.rows[0]);

      if (!user || !user.active) {
        await client.query('ROLLBACK');
        throw new AppError(401, 'Account is unavailable');
      }

      const revokedAt = new Date().toISOString();

      await client.query(
        `UPDATE refresh_tokens
         SET data = data || $1::jsonb,
             updated_at = NOW()
         WHERE id = $2`,
        [
          JSON.stringify({ revokedAt }),
          current.id,
        ],
      );

      const next = await createRefreshToken(user.id, client);

      await client.query(
        `UPDATE refresh_tokens
         SET data = data || $1::jsonb,
             updated_at = NOW()
         WHERE id = $2`,
        [
          JSON.stringify({ replacedBy: next.id }),
          current.id,
        ],
      );

      const accessToken = await createAccessToken(user);

      await client.query('COMMIT');

      return {
        accessToken,
        refreshToken: next.rawToken,
        tokenType: 'Bearer',
        expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
      };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Transaction may already have been committed or rolled back.
      }

      throw error;
    } finally {
      client.release();
    }
  },

  async logout(
    rawToken: string | undefined,
    userId: string,
    req: Request,
  ) {
    if (rawToken) {
      await pool.query(
        `UPDATE refresh_tokens
         SET data = data || $1::jsonb,
             updated_at = NOW()
         WHERE token_hash = $2
           AND user_id = $3
           AND data->>'revokedAt' IS NULL`,
        [
          JSON.stringify({ revokedAt: new Date().toISOString() }),
          digest(rawToken),
          userId,
        ],
      );
    }

    await writeAudit({
      userId,
      action: 'logout',
      module: 'auth',
      req,
    });
  },

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await userRepository.findById(userId);

    if (
      !user ||
      !(await argon2.verify(user.passwordHash, currentPassword))
    ) {
      throw new AppError(400, 'Current password is incorrect');
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });

    const changedAt = new Date();

    await updateUserData(userId, {
      passwordHash,
      passwordChangedAt: changedAt.toISOString(),
      tokenVersion: user.tokenVersion + 1,
    });

    await revokeUserRefreshTokens(userId, pool as unknown as PoolClient, changedAt);
  },

  async forgotPassword(email: string) {
    const generic = {
      message:
        'If an active account exists, password reset instructions will be sent.',
    };

    if (!env.SMTP_HOST || !env.MAIL_FROM || !env.PASSWORD_RESET_URL) {
      throw new AppError(503, 'Password reset delivery is not configured');
    }

    const user = await userRepository.findByEmail(email);

    if (!user || !user.active) return generic;

    const token = randomBytes(32).toString('base64url');
    const resetHash = digest(token);
    const expiresAt = new Date(Date.now() + 30 * 60_000);

    await updateUserData(user.id, {
      passwordResetHash: resetHash,
      passwordResetExpiresAt: expiresAt.toISOString(),
    });

    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === 'true',
      ...(env.SMTP_USER && env.SMTP_PASSWORD
        ? {
            auth: {
              user: env.SMTP_USER,
              pass: env.SMTP_PASSWORD,
            },
          }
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
    } catch {
      // Do not expose account existence or reset tokens in API responses.
    }

    return generic;
  },

  async resetPassword(token: string, newPassword: string) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const result = await client.query<StoredRow>(
        `SELECT id, data
         FROM users
         WHERE data->>'passwordResetHash' = $1
           AND (data->>'passwordResetExpiresAt')::timestamptz > NOW()
           AND data->>'active' = 'true'
         FOR UPDATE`,
        [digest(token)],
      );

      const user = mapUser(result.rows[0]);

      if (!user) {
        await client.query('ROLLBACK');
        throw new AppError(400, 'Password reset token is invalid or expired');
      }

      const passwordHash = await argon2.hash(newPassword, {
        type: argon2.argon2id,
      });

      const changedAt = new Date().toISOString();

      await updateUserData(
        user.id,
        {
          passwordHash,
          passwordChangedAt: changedAt,
          passwordResetHash: null,
          passwordResetExpiresAt: null,
          tokenVersion: user.tokenVersion + 1,
        },
        client,
      );

      await revokeUserRefreshTokens(user.id, client);

      await client.query('COMMIT');

      await writeAudit({
        userId: user.id,
        action: 'password_reset',
        module: 'auth',
      });
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Transaction may already be closed.
      }

      throw error;
    } finally {
      client.release();
    }
  },

  async createUser(input: {
    name: string;
    email: string;
    password: string;
    role: 'admin' | 'manager' | 'accountant' | 'staff';
    weddingIds: string[];
  }) {
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
    });

    const user = await userRepository.create({
      name: input.name,
      email: input.email,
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
