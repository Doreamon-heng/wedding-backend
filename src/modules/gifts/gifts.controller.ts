import type { Request, Response } from 'express';
import type { ApiRequest } from '../../types/http.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { giftsService } from './gifts.service.js';
import { requestParam } from '../../utils/request-param.js';
const scope = (req: Request) => (req as ApiRequest).user!;
export const giftsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const x = await giftsService.list(
      requestParam(req, 'weddingId'),
      scope(req),
      req.query,
    );
    sendSuccess(res, 200, 'Gift records retrieved', x.data, x.meta);
  }),
  create: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      201,
      'Gift record created',
      await giftsService.create(
        requestParam(req, 'weddingId'),
        req.body,
        scope(req),
      ),
    ),
  ),
  get: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      200,
      'Gift record retrieved',
      await giftsService.get(
        requestParam(req, 'weddingId'),
        requestParam(req, 'recordId'),
        scope(req),
      ),
    ),
  ),
  update: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      200,
      'Gift record updated',
      await giftsService.update(
        requestParam(req, 'weddingId'),
        requestParam(req, 'recordId'),
        req.body,
        scope(req),
      ),
    ),
  ),
  remove: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      200,
      'Gift record deleted',
      await giftsService.remove(
        requestParam(req, 'weddingId'),
        requestParam(req, 'recordId'),
        req.body.version,
        scope(req),
      ),
    ),
  ),
  restore: asyncHandler(async (req: Request, res: Response) =>
    sendSuccess(
      res,
      200,
      'Gift record restored',
      await giftsService.restore(
        requestParam(req, 'weddingId'),
        requestParam(req, 'recordId'),
        req.body.version,
        scope(req),
      ),
    ),
  ),
};
