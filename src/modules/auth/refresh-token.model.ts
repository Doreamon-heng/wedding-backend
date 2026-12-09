
import { PgModel } from '../../config/postgres-model.js';

export type RefreshTokenRecord = {
  id: string;
  _id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date | string;
  revokedAt: Date | string | null;
  replacedBy: string | null;
  createdAt?: Date | string;
  updatedAt?: Date | string | null;
};

export const RefreshToken = new PgModel('refresh_tokens');
