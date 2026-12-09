import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { backupsService } from './backups.service.js';
import { requestParam } from '../../utils/request-param.js';
import { registerBackupSchema, verificationSchema } from './backups.validation.js';
export const backupsRouter = Router();
backupsRouter.use(authenticate, authorize('admin'));
backupsRouter.get('/', asyncHandler(async (_req, res) => sendSuccess(res, 200, 'Backup history', await backupsService.list())));
backupsRouter.post('/', validate(registerBackupSchema), asyncHandler(async (req, res) => sendSuccess(res, 201, 'Backup metadata registered', await backupsService.register(req.body, req.user.id))));
backupsRouter.post('/:id/verify', validate(verificationSchema), asyncHandler(async (req, res) => sendSuccess(res, 200, 'Backup verification recorded', await backupsService.verify(requestParam(req, 'id'), req.body, req.user.id))));
backupsRouter.post('/:id/restore', asyncHandler(async (req, res) => sendSuccess(res, 202, 'Restore request queued for backup provider', await backupsService.requestRestore(requestParam(req, 'id'), req.user.id))));
//# sourceMappingURL=backups.route.js.map