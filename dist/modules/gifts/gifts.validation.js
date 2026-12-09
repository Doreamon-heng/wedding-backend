import { z } from 'zod';
const common = {
    envelopeNumber: z.string().trim().max(80).optional(),
    familySide: z.enum(['bride', 'groom']),
    receivedAt: z.coerce.date(),
    notes: z.string().max(2000).optional(),
};
export const createGiftSchema = z.object({
    params: z.object({ weddingId: z.string().regex(/^[a-f\d]{24}$/i) }),
    body: z
        .discriminatedUnion('giftType', [
        z.object({
            ...common,
            recordId: z.string().uuid(),
            guestId: z.string().regex(/^[a-f\d]{24}$/i),
            giftType: z.literal('cash'),
            amount: z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/),
            currency: z.enum(['USD', 'KHR']),
        }),
        z.object({
            ...common,
            recordId: z.string().uuid(),
            guestId: z.string().regex(/^[a-f\d]{24}$/i),
            giftType: z.literal('physical'),
            description: z.string().trim().min(1).max(2000),
        }),
    ])
        .refine((v) => !('amount' in v) || Number(v.amount) > 0, 'Amount must be positive'),
});
export const updateGiftSchema = z.object({
    params: z.object({
        weddingId: z.string().regex(/^[a-f\d]{24}$/i),
        recordId: z.string().uuid(),
    }),
    body: z
        .object({
        version: z.number().int().positive(),
        envelopeNumber: z.string().trim().max(80).nullable().optional(),
        receivedAt: z.coerce.date().optional(),
        amount: z
            .string()
            .regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/)
            .optional(),
        currency: z.enum(['USD', 'KHR']).optional(),
        description: z.string().trim().min(1).max(2000).nullable().optional(),
        notes: z.string().max(2000).nullable().optional(),
    })
        .refine((x) => Object.keys(x).some((k) => k !== 'version'), 'At least one field is required')
        .refine((x) => x.amount === undefined || Number(x.amount) > 0, 'Amount must be positive'),
});
export const versionSchema = z.object({
    params: z.object({
        weddingId: z.string().regex(/^[a-f\d]{24}$/i),
        recordId: z.string().uuid(),
    }),
    body: z.object({ version: z.number().int().positive() }),
});
//# sourceMappingURL=gifts.validation.js.map