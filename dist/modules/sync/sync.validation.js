import { z } from 'zod';
const operation = z.object({
    operationId: z.string().uuid(), idempotencyKey: z.string().min(16).max(128), module: z.enum(['gifts', 'guests', 'weddings']), action: z.enum(['create', 'update', 'delete']), recordId: z.string(),
    weddingId: z.string().regex(/^[a-f\d]{24}$/i), baseVersion: z.number().int().positive().optional(), participationVersion: z.number().int().positive().optional(), payload: z.record(z.string(), z.unknown()),
}).superRefine((x, ctx) => {
    if (x.module === 'gifts' && !z.string().uuid().safeParse(x.recordId).success)
        ctx.addIssue({ code: 'custom', path: ['recordId'], message: 'Gift record ID must be a UUID' });
    if (x.module !== 'gifts' && !/^[a-f\d]{24}$/i.test(x.recordId))
        ctx.addIssue({ code: 'custom', path: ['recordId'], message: 'Record ID must be a Mongo ObjectId' });
    if (x.module === 'weddings' && x.recordId.toLowerCase() !== x.weddingId.toLowerCase())
        ctx.addIssue({ code: 'custom', path: ['weddingId'], message: 'Wedding ID must match record ID' });
    if (x.action === 'update' && x.baseVersion === undefined)
        ctx.addIssue({ code: 'custom', path: ['baseVersion'], message: 'Update operations require baseVersion' });
    if (x.action === 'delete' && x.baseVersion === undefined && x.participationVersion === undefined)
        ctx.addIssue({ code: 'custom', path: ['baseVersion'], message: 'Delete operations require a server version' });
});
export const pushSchema = z.object({ body: z.object({ operations: z.array(operation).min(1).max(100) }) });
export const pullSchema = z.object({ query: z.object({ cursor: z.string().datetime().optional(), limit: z.coerce.number().int().min(1).max(500).default(100) }) });
export const resolveSchema = z.object({ body: z.object({ operationId: z.string().uuid(), resolution: z.enum(['keep_server', 'use_client']), payload: z.record(z.string(), z.unknown()).optional(), baseVersion: z.number().int().positive().optional() }).refine((x) => x.resolution !== 'use_client' || (x.payload !== undefined && x.baseVersion !== undefined), 'Client resolution requires payload and baseVersion') });
//# sourceMappingURL=sync.validation.js.map