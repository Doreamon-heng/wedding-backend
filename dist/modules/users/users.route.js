import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorize } from '../../middlewares/authorize.js';
import { validate } from '../../middlewares/validate.js';
import { usersController } from './users.controller.js';
import { createUserSchema, updateUserSchema } from '../auth/auth.validation.js';
export const usersRouter = Router();
usersRouter.use(authenticate, authorize('admin'));
usersRouter.get('/', usersController.list);
usersRouter.post('/', validate(createUserSchema), usersController.create);
usersRouter.patch('/:id', validate(updateUserSchema), usersController.update);
usersRouter.post('/:id/suspend', usersController.setActive(false));
usersRouter.post('/:id/activate', usersController.setActive(true));
//# sourceMappingURL=users.route.js.map