import { z } from 'zod';
const ownerSchema = z.object({
    khmerName: z.string().trim().max(160).optional(), englishName: z.string().trim().max(160).optional(), chineseName: z.string().trim().max(160).optional(),
    phone: z.string().trim().max(40).optional(), address: z.string().trim().max(500).optional(), photo: z.string().trim().max(1000).optional(),
});
const weddingFields = {
    title: z.string().trim().max(240).optional(), groom: ownerSchema.optional(), bride: ownerSchema.optional(), ownersArchivedAt: z.coerce.date().nullable().optional(),
    groomNameKh: z.string().max(160).optional(), groomNameEn: z.string().max(160).optional(), groomNameZh: z.string().max(160).optional(),
    brideNameKh: z.string().max(160).optional(), brideNameEn: z.string().max(160).optional(), brideNameZh: z.string().max(160).optional(),
    phone: z.string().max(40).optional(), weddingDate: z.coerce.date(), weddingTime: z.string().max(20).optional(), venue: z.string().max(240).optional(), address: z.string().max(500).optional(), description: z.string().max(4000).optional(), image: z.string().max(1000).optional(), status: z.enum(['upcoming', 'active', 'completed', 'cancelled']).optional(),
};
export const createWeddingSchema = z.object({ body: z.object(weddingFields).refine((v) => v.groomNameKh || v.groomNameEn || v.brideNameKh || v.brideNameEn || v.groom?.khmerName || v.groom?.englishName || v.groom?.chineseName || v.bride?.khmerName || v.bride?.englishName || v.bride?.chineseName || v.title || v.venue, 'Wedding details are required') });
export const updateWeddingSchema = z.object({ params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }), body: z.object({ ...weddingFields, version: z.number().int().positive() }).partial().extend({ version: z.number().int().positive() }).refine((v) => Object.keys(v).some((key) => key !== 'version'), 'At least one field is required') });
export const updateWeddingOwnersSchema = z.object({
    params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
    body: z.object({ groom: ownerSchema, bride: ownerSchema, version: z.number().int().positive() }),
});
//# sourceMappingURL=weddings.validation.js.map