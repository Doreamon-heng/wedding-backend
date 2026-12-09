import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import { addParticipationSchema, createGuestSchema, updateGuestSchema } from './guests.validation.js';
import { guestsController } from './guests.controller.js';
export const guestsRouter = Router({ mergeParams: true });
guestsRouter.use(authenticate);
guestsRouter.get('/', guestsController.list);
guestsRouter.get('/:id/gift-history', guestsController.giftHistory);
guestsRouter.post('/:id/participations', authorize('admin', 'manager', 'staff'), validate(addParticipationSchema), guestsController.addParticipation);
guestsRouter.get('/:id', guestsController.get);
guestsRouter.post('/', authorize('admin', 'manager', 'staff'), validate(createGuestSchema), guestsController.create);
guestsRouter.patch('/:id', authorize('admin', 'manager', 'staff'), validate(updateGuestSchema), guestsController.update);
guestsRouter.delete('/:id', authorize('admin', 'manager', 'staff'), guestsController.archive);
//# sourceMappingURL=guests.route.js.map