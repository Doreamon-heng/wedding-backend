import { z } from 'zod';
export const loginSchema = z.object({ body: z.object({ email: z.string().email().max(254), password: z.string().min(1).max(128) }) });
export const refreshSchema = z.object({ body: z.object({ refreshToken: z.string().min(32) }) });
export const logoutSchema = refreshSchema;
export const changePasswordSchema = z.object({ body: z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128) }) });
export const forgotPasswordSchema = z.object({ body: z.object({ email: z.string().email().max(254) }) });
export const resetPasswordSchema = z.object({ body: z.object({ token: z.string().min(32).max(256), newPassword: z.string().min(12).max(128) }) });
export const registerWeddingOwnerSchema = z.object({ body: z.object({
        email: z.string().trim().email().max(254), password: z.string().min(12).max(128), phone: z.string().trim().min(7).max(40),
    }) });
export const createUserSchema = z.object({ body: z.object({ name: z.string().trim().min(1).max(160), email: z.string().email().max(254), password: z.string().min(12).max(128), role: z.enum(['admin', 'manager', 'accountant', 'staff']), weddingIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).default([]) }) });
export const updateUserSchema = z.object({ params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }), body: z.object({ name: z.string().trim().min(1).max(160).optional(), role: z.enum(['admin', 'manager', 'accountant', 'staff']).optional(), weddingIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).optional(), permissions: z.array(z.string().max(120)).optional() }).refine((x) => Object.keys(x).length > 0, 'At least one field is required') });
//# sourceMappingURL=auth.validation.js.map