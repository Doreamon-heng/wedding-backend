import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { weddingsService } from './weddings.service.js';
import { requestParam } from '../../utils/request-param.js';
export const weddingsController = {
    list: asyncHandler(async (req, res) => { const result = await weddingsService.list(req.user, req.query); sendSuccess(res, 200, 'Weddings retrieved', result.data, result.meta); }),
    get: asyncHandler(async (req, res) => sendSuccess(res, 200, 'Wedding retrieved', await weddingsService.get(requestParam(req, 'id'), req.user))),
    statistics: asyncHandler(async (req, res) => sendSuccess(res, 200, 'Wedding statistics', await weddingsService.statistics(requestParam(req, 'id'), req.user))),
    create: asyncHandler(async (req, res) => sendSuccess(res, 201, 'Wedding created', await weddingsService.create(req.body, req.user))),
    createOwner: asyncHandler(async (req, res) => sendSuccess(res, 201, 'Wedding created', await weddingsService.createForOwner(req.body, req.user))),
    update: asyncHandler(async (req, res) => sendSuccess(res, 200, 'Wedding updated', await weddingsService.update(requestParam(req, 'id'), req.body, req.user))),
    updateOwners: asyncHandler(async (req, res) => sendSuccess(res, 200, 'Wedding owners updated', await weddingsService.updateOwners(requestParam(req, 'id'), req.body, req.user))),
    archiveOwners: (restore = false) => asyncHandler(async (req, res) => sendSuccess(res, 200, restore ? 'Wedding owners restored' : 'Wedding owners archived', await weddingsService.archiveOwners(requestParam(req, 'id'), req.user, restore))),
    archive: asyncHandler(async (req, res) => sendSuccess(res, 200, 'Wedding archived', await weddingsService.archive(requestParam(req, 'id'), req.user))),
};
//# sourceMappingURL=weddings.controller.js.map