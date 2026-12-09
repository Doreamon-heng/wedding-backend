import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { reportsService } from './reports.service.js';
import { authorize } from '../../middlewares/authorize.js';
import { requestParam } from '../../utils/request-param.js';
import { reportsController } from './reports.controller.js';
export const reportsRouter = Router({ mergeParams: true });
reportsRouter.use(authenticate);
reportsRouter.get('/summary', authorize('admin', 'manager', 'accountant'), reportsController.summary);
reportsRouter.get('/export', authorize('admin', 'manager', 'accountant'), reportsController.export);
reportsRouter.get('/print', authorize('admin', 'manager', 'accountant'), reportsController.print);
reportsRouter.get('/daily', authorize('admin', 'manager', 'accountant'), asyncHandler(async (req, res) => sendSuccess(res, 200, 'Daily gift summary', await reportsService.timeSeries(requestParam(req, 'weddingId'), req.user, 'day', String(req.query.date ?? '')))));
reportsRouter.get('/monthly', authorize('admin', 'manager', 'accountant'), asyncHandler(async (req, res) => sendSuccess(res, 200, 'Monthly gift summary', await reportsService.timeSeries(requestParam(req, 'weddingId'), req.user, 'month', String(req.query.month ?? '')))));
//# sourceMappingURL=reports.route.js.map