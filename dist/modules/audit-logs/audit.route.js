import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { AuditLog } from './audit-log.model.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
export const auditRouter = Router();
auditRouter.use(authenticate, authorize('admin'));
auditRouter.get('/', asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const filter = {};
    if (typeof req.query.weddingId === 'string')
        filter.weddingId = req.query.weddingId;
    if (typeof req.query.module === 'string')
        filter.module = req.query.module;
    const [data, total] = await Promise.all([AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), AuditLog.countDocuments(filter)]);
    sendSuccess(res, 200, 'Audit records retrieved', data, { page, limit, total });
}));
//# sourceMappingURL=audit.route.js.map