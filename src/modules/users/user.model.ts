
import { PgModel } from '../../config/postgres-model.js';

export type UserRecord = {
  id: string;
  _id: string;
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  role: string;
  accountType: 'system' | 'weddingOwner';
  weddingIds: string[];
  active: boolean;
  permissions: string[];
  passwordChangedAt: Date | string;
  tokenVersion: number;
  lastLoginAt: Date | string | null;
  passwordResetHash: string | null;
  passwordResetExpiresAt: Date | string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string | null;
};

export const User = new PgModel('users');
