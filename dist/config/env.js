import 'dotenv/config';
import { z } from 'zod';
const envSchema = z.object({
    NODE_ENV: z
        .enum(['development', 'test', 'production'])
        .default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().min(1),
    JWT_ACCESS_SECRET: z.string().min(32),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z.enum(['true', 'false']).default('false'),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    MAIL_FROM: z.string().min(1).max(254).optional(),
    PASSWORD_RESET_URL: z.string().url().optional(),
    REPORT_FONT_PATH: z.string().optional(),
    LOG_LEVEL: z
        .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
        .default('info'),
    CORS_ORIGINS: z.string().default('wedding-gift-record-front-end.vercel.app'),
    TRUST_PROXY: z.enum(['true', 'false']).default('false'),
});
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    // Deliberately report variable names and validation issues, never their values.
    console.error('Invalid environment configuration:', parsed.error.issues
        .map(({ path, message }) => `${path.join('.')}: ${message}`)
        .join('; '));
    process.exit(1);
}
export const env = {
    ...parsed.data,
    corsOrigins: parsed.data.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    trustProxy: parsed.data.TRUST_PROXY === 'true',
};
//# sourceMappingURL=env.js.map