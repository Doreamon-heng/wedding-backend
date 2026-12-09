import type { Request, Response } from 'express';
import type { ApiRequest } from '../../types/http.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { weddingsService } from './weddings.service.js';
import { requestParam } from '../../utils/request-param.js';

export const weddingsController = {
  list: asyncHandler(async (req: Request, res: Response) => { const result = await weddingsService.list((req as ApiRequest).user!, req.query); sendSuccess(res, 200, 'Weddings retrieved', result.data, result.meta); }),
  get: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Wedding retrieved', await weddingsService.get(requestParam(req,'id'), (req as ApiRequest).user!))),
  statistics: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Wedding statistics', await weddingsService.statistics(requestParam(req,'id'), (req as ApiRequest).user!))),
  create: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 201, 'Wedding created', await weddingsService.create(req.body, (req as ApiRequest).user!))),
  createOwner: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 201, 'Wedding created', await weddingsService.createForOwner(req.body, (req as ApiRequest).user!))),
  update: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Wedding updated', await weddingsService.update(requestParam(req,'id'), req.body, (req as ApiRequest).user!))),
  updateOwners: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Wedding owners updated', await weddingsService.updateOwners(requestParam(req,'id'), req.body, (req as ApiRequest).user!))),
  archiveOwners: (restore = false) => asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, restore ? 'Wedding owners restored' : 'Wedding owners archived', await weddingsService.archiveOwners(requestParam(req,'id'), (req as ApiRequest).user!, restore))),
  archive: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Wedding archived', await weddingsService.archive(requestParam(req,'id'), (req as ApiRequest).user!))),
};
