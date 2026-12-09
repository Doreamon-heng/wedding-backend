import compression from 'compression';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler, notFoundHandler } from './middlewares/error-handler.js';
import { requestContext } from './middlewares/request-context.js';
import { healthRouter } from './modules/health/health.route.js';
import { openApiDocument } from './openapi.js';
import { authRouter } from './modules/auth/auth.route.js';
import { usersRouter } from './modules/users/users.route.js';
import { weddingsRouter } from './modules/weddings/weddings.route.js';
import { guestsRouter } from './modules/guests/guests.route.js';
import { giftsRouter } from './modules/gifts/gifts.route.js';
import { reportsRouter } from './modules/reports/reports.route.js';
import { syncRouter } from './modules/sync/sync.route.js';
import { backupsRouter } from './modules/backups/backups.route.js';
import { auditRouter } from './modules/audit-logs/audit.route.js';
import { transactionsRouter } from './modules/transactions/transactions.route.js';
import { localizedMessage } from './utils/messages.js';
import type { ApiRequest } from './types/http.js';

export const app = express();

if (env.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    const allowed = !origin
      || env.corsOrigins.includes(origin)
      || (env.NODE_ENV === 'development' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
    callback(null, allowed);
  },
  credentials: true,
}));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(requestContext);
app.use(pinoHttp.default({ logger, genReqId: (req) => req.headers['x-request-id']?.toString() ?? 'request-id-unavailable' }));
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false, handler: (req, res) => res.status(429).json({ success: false, message: localizedMessage((req as ApiRequest).context?.language, 'rateLimited'), errors: [], data: null }) }));

app.use('/api/v1/health', healthRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/users', usersRouter);
app.use('/api/v1/weddings', weddingsRouter);
app.use('/api/v1/weddings/:weddingId/guests', guestsRouter);
app.use('/api/v1/weddings/:weddingId/gifts', giftsRouter);
app.use('/api/v1/weddings/:weddingId/transactions', transactionsRouter);
app.use('/api/v1/weddings/:weddingId/reports', reportsRouter);
app.use('/api/v1/sync', syncRouter);
app.use('/api/v1/backups', backupsRouter);
app.use('/api/v1/audit-logs', auditRouter);
app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
app.get('/api/v1/openapi.json', (_req, res) => res.json(openApiDocument));

app.use(notFoundHandler);
app.use(errorHandler);
