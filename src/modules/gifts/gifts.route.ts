import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import {
  createGiftSchema,
  updateGiftSchema,
  versionSchema,
} from './gifts.validation.js';
import { giftsController } from './gifts.controller.js';
import { verifyGift } from './gifts.verify.js';
import { requirePermission } from '../../middlewares/authorize.js';
export const giftsRouter = Router({ mergeParams: true });
giftsRouter.use(authenticate);
giftsRouter.get('/', giftsController.list);
giftsRouter.post(
  '/',
  authorize('admin', 'manager', 'staff'),
  validate(createGiftSchema),
  giftsController.create,
);
giftsRouter.get('/:recordId', giftsController.get);
giftsRouter.patch(
  '/:recordId',
  authorize('admin', 'manager', 'staff'),
  validate(updateGiftSchema),
  giftsController.update,
);
giftsRouter.delete(
  '/:recordId',
  authorize('admin', 'manager', 'staff'),
  validate(versionSchema),
  giftsController.remove,
);
giftsRouter.post(
  '/:recordId/restore',
  authorize('admin', 'manager'),
  validate(versionSchema),
  giftsController.restore,
);
giftsRouter.post(
  '/:recordId/verify',
  requirePermission('gifts:verify'),
  verifyGift,
);
