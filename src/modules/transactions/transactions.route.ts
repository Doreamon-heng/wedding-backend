import { Router } from 'express';
import type { Request, Response } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import type { ApiRequest } from '../../types/http.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { requestParam } from '../../utils/request-param.js';
import { transactionsService } from './transactions.service.js';
export const transactionsRouter = Router({ mergeParams: true });
transactionsRouter.use(authenticate);
transactionsRouter.get('/', asyncHandler(async (req: Request, res: Response) => {
  const result = await transactionsService.ledger(requestParam(req,'weddingId'), (req as ApiRequest).user!, req.query);
  sendSuccess(res, 200, 'Financial transactions retrieved', result.data, result.meta);
}));
transactionsRouter.get('/guest/:guestId', asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Guest contribution retrieved', await transactionsService.guestContribution(requestParam(req,'weddingId'), requestParam(req,'guestId'), (req as ApiRequest).user!))));
