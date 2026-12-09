
import { randomUUID } from 'node:crypto';
import { pool } from '../../config/database.js';
import type { Role } from '../../constants/permissions.js';
import type { UserRecord } from './user.model.js';

type NewUser = {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  weddingIds: string[];
  phone?: string;
  accountType?: 'system' | 'weddingOwner';
};

type UserRow = {
  id: string;
  data: Record<string, unknown>;
};

function mapUser(row: UserRow | undefined): UserRecord | null {
  if (!row) return null;

  return {
    ...row.data,
    id: row.id,
    _id: row.id,
  } as UserRecord;
}

export const userRepository = {
  async findByEmail(email: string): Promise<UserRecord | null> {
    const result = await pool.query<UserRow>(
      `SELECT id, data
       FROM users
       WHERE lower(email) = lower($1)
       LIMIT 1`,
      [email.trim()],
    );

    return mapUser(result.rows[0]);
  },

  async findById(id: string): Promise<UserRecord | null> {
    const result = await pool.query<UserRow>(
      `SELECT id, data FROM users WHERE id = $1 LIMIT 1`,
      [id],
    );

    return mapUser(result.rows[0]);
  },

  async create(input: NewUser): Promise<UserRecord> {
    const id = randomUUID();
    const email = input.email.trim().toLowerCase();

    const data = {
      name: input.name.trim(),
      email,
      passwordHash: input.passwordHash,
      phone: input.phone ?? '',
      role: input.role,
      accountType: input.accountType ?? 'system',
      weddingIds: input.weddingIds,
      active: true,
      permissions: [],
      passwordChangedAt: new Date().toISOString(),
      tokenVersion: 0,
      lastLoginAt: null,
      passwordResetHash: null,
      passwordResetExpiresAt: null,
    };

    const result = await pool.query<UserRow>(
      `INSERT INTO users (id, email, data, version, created_at, updated_at)
       VALUES ($1, $2, $3::jsonb, 0, NOW(), NOW())
       RETURNING id, data`,
      [id, email, JSON.stringify(data)],
    );

    return mapUser(result.rows[0])!;
  },
};
