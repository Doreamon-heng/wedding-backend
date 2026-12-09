import type { Request, Response } from 'express';
import type { ApiRequest } from '../../types/http.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { guestsService } from './guests.service.js';
import { requestParam } from '../../utils/request-param.js';
const user = (req: Request) => (req as ApiRequest).user!;
export const guestsController = {
  list: asyncHandler(async (req: Request, res: Response) => { const x = await guestsService.list(requestParam(req,'weddingId'), user(req), req.query); sendSuccess(res, 200, 'Guests retrieved', x.data, x.meta); }),
  get: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Guest retrieved', await guestsService.get(requestParam(req,'weddingId'), requestParam(req,'id'), user(req)))),
  giftHistory: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Guest gift history', await guestsService.giftHistory(requestParam(req,'weddingId'), requestParam(req,'id'), user(req)))),
  addParticipation: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 201, 'Guest added to wedding', await guestsService.addParticipation(requestParam(req,'weddingId'), requestParam(req,'id'), req.body, user(req)))),
  create: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 201, 'Guest created', await guestsService.create(requestParam(req,'weddingId'), req.body, user(req)))),
  update: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Guest updated', await guestsService.update(requestParam(req,'weddingId'), requestParam(req,'id'), req.body, user(req)))),
  archive: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Guest archived', await guestsService.archive(requestParam(req,'weddingId'), requestParam(req,'id'), user(req)))),
};
