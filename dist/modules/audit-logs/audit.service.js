import { AuditLog } from './audit-log.model.js';
export async function writeAudit(input) {
    await AuditLog.create([{ userId: input.userId ?? null, weddingId: input.weddingId ?? null, action: input.action, module: input.module,
            recordId: input.recordId ?? null, previousData: input.previousData ?? null, newData: input.newData ?? null,
            ipAddress: input.req?.ip ?? null, deviceInfo: input.req?.header('user-agent')?.slice(0, 500) ?? null }], input.session ? { session: input.session } : {});
}
//# sourceMappingURL=audit.service.js.map