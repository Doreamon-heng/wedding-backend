import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate } from '../../middlewares/validate.js';
import { pushSchema, pullSchema, resolveSchema } from './sync.validation.js';
import { syncController } from './sync.controller.js';
export const syncRouter = Router();
syncRouter.use(authenticate);
syncRouter.post('/push', validate(pushSchema), syncController.push);
syncRouter.get('/pull', validate(pullSchema), syncController.pull);
syncRouter.get('/status', syncController.status);
syncRouter.post('/resolve-conflict', validate(resolveSchema), syncController.resolve);
//# sourceMappingURL=sync.route.js.map