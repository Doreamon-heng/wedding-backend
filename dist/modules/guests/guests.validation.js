import { z } from 'zod';
const guestFields = {
    khmerName: z.string().max(160).optional(),
    englishName: z.string().max(160).optional(),
    chineseName: z.string().max(160).optional(),
    phone: z.string().max(40).optional(),
    gender: z.enum(['female', 'male', 'other', 'unspecified']).optional(),
    address: z.string().max(500).optional(),
    notes: z.string().max(2000).optional(),
    relationship: z.string().max(120).optional(),
    familySide: z.enum(['bride', 'groom']),
    guestType: z.enum(['individual', 'couple', 'family']).default('individual'),
};
export const createGuestSchema = z.object({
    params: z.object({ weddingId: z.string().regex(/^[a-f\d]{24}$/i) }),
    body: z
        .object(guestFields)
        .refine((x) => x.khmerName || x.englishName || x.chineseName, 'At least one guest name is required'),
});
export const updateGuestSchema = z.object({
    params: z.object({
        weddingId: z.string().regex(/^[a-f\d]{24}$/i),
        id: z.string().regex(/^[a-f\d]{24}$/i),
    }),
    body: z
        .object(guestFields)
        .partial()
        .refine((x) => Object.keys(x).length > 0, 'At least one field is required'),
});
export const addParticipationSchema = z.object({
    params: z.object({
        weddingId: z.string().regex(/^[a-f\d]{24}$/i),
        id: z.string().regex(/^[a-f\d]{24}$/i),
    }),
    body: z.object({
        familySide: z.enum(['bride', 'groom']),
        guestType: z.enum(['individual', 'couple', 'family']).default('individual'),
        relationship: z.string().max(120).optional(),
    }),
});
//# sourceMappingURL=guests.validation.js.map