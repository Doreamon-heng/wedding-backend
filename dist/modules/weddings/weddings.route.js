import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import { createWeddingSchema, updateWeddingOwnersSchema, updateWeddingSchema } from './weddings.validation.js';
import { weddingsController } from './weddings.controller.js';
export const weddingsRouter = Router();
weddingsRouter.use(authenticate);
weddingsRouter.get('/', weddingsController.list);
weddingsRouter.get('/:id', weddingsController.get);
weddingsRouter.get('/:id/statistics', weddingsController.statistics);
weddingsRouter.patch('/:id/owners', authorize('admin'), validate(updateWeddingOwnersSchema), weddingsController.updateOwners);
weddingsRouter.delete('/:id/owners', authorize('admin'), weddingsController.archiveOwners(false));
weddingsRouter.post('/:id/owners/restore', authorize('admin'), weddingsController.archiveOwners(true));
weddingsRouter.post('/owner', validate(createWeddingSchema), weddingsController.createOwner);
weddingsRouter.post('/', authorize('admin', 'manager'), validate(createWeddingSchema), weddingsController.create);
weddingsRouter.patch('/:id', authorize('admin', 'manager'), validate(updateWeddingSchema), weddingsController.update);
weddingsRouter.delete('/:id', authorize('admin', 'manager'), weddingsController.archive);
//# sourceMappingURL=weddings.route.js.map