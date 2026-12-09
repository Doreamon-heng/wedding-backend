import type { Request, Response } from 'express';
import type { ApiRequest } from '../../types/http.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { syncService } from './sync.service.js';
const scope = (req: Request) => (req as ApiRequest).user!;
export const syncController = {
  push: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Synchronization push processed', await syncService.push(req.body.operations, scope(req)))),
  pull: asyncHandler(async (req: Request, res: Response) => { const x = await syncService.pull(scope(req), typeof req.query.cursor === 'string' ? req.query.cursor : undefined, Number(req.query.limit) || 100); sendSuccess(res, 200, 'Synchronization changes retrieved', x); }),
  status: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Synchronization status', await syncService.status(scope(req).id))),
  resolve: asyncHandler(async (req: Request, res: Response) => sendSuccess(res, 200, 'Synchronization conflict resolved', await syncService.resolve(scope(req), req.body.operationId, req.body.resolution, req.body.payload, req.body.baseVersion))),
};
