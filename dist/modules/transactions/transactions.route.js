import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { requestParam } from '../../utils/request-param.js';
import { transactionsService } from './transactions.service.js';
export const transactionsRouter = Router({ mergeParams: true });
transactionsRouter.use(authenticate);
transactionsRouter.get('/', asyncHandler(async (req, res) => {
    const result = await transactionsService.ledger(requestParam(req, 'weddingId'), req.user, req.query);
    sendSuccess(res, 200, 'Financial transactions retrieved', result.data, result.meta);
}));
transactionsRouter.get('/guest/:guestId', asyncHandler(async (req, res) => sendSuccess(res, 200, 'Guest contribution retrieved', await transactionsService.guestContribution(requestParam(req, 'weddingId'), requestParam(req, 'guestId'), req.user))));
//# sourceMappingURL=transactions.route.js.map