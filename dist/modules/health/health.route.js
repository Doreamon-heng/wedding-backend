import { Router } from 'express';
import mongoose from 'mongoose';
import { sendSuccess } from '../../utils/api-response.js';
export const healthRouter = Router();
healthRouter.get('/', (_req, res) => {
    const database = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
    sendSuccess(res, database === 'connected' ? 200 : 503, 'Service health', { status: database === 'connected' ? 'ok' : 'degraded', database, timestamp: new Date().toISOString() });
});
//# sourceMappingURL=health.route.js.map