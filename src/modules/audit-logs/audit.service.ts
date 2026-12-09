import type { Request } from 'express';
import { AuditLog } from './audit-log.model.js';
import type { ClientSession } from 'mongoose';

export async function writeAudit(input: { userId?: string | null; weddingId?: string | null; action: string; module: string; recordId?: string | null; previousData?: unknown; newData?: unknown; req?: Request; session?: ClientSession }): Promise<void> {
  await AuditLog.create([{ userId: input.userId ?? null, weddingId: input.weddingId ?? null, action: input.action, module: input.module,
    recordId: input.recordId ?? null, previousData: input.previousData ?? null, newData: input.newData ?? null,
    ipAddress: input.req?.ip ?? null, deviceInfo: input.req?.header('user-agent')?.slice(0, 500) ?? null }], input.session ? { session: input.session } : {});
}
