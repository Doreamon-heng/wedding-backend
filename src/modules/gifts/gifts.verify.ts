import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/async-handler.js';
import { sendSuccess } from '../../utils/api-response.js';
import { AppError } from '../../middlewares/error-handler.js';
import type { ApiRequest } from '../../types/http.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import { GiftRecord } from './gift-record.model.js';
import mongoose from 'mongoose';
import { canAccessWedding } from './gifts.service.js';
import { requestParam } from '../../utils/request-param.js';

export const verifyGift = asyncHandler(async (req: Request, res: Response) => {
  const user = (req as ApiRequest).user!;
  const weddingId = requestParam(req, 'weddingId');
  await canAccessWedding(weddingId, user);
  const session = await mongoose.startSession();
  let gift!: InstanceType<typeof GiftRecord>;
  try {
    await session.withTransaction(async () => {
      const previous = await GiftRecord.findOne({
        weddingId,
        recordId: requestParam(req, 'recordId'),
        deletedAt: null,
      }).session(session);
      if (!previous) throw new AppError(404, 'Gift record not found');
      if (previous.verifiedBy)
        throw new AppError(409, 'Gift record is already verified');
      gift = (await GiftRecord.findOneAndUpdate(
        { _id: previous.id, version: previous.version, verifiedBy: null },
        { $set: { verifiedBy: user.id }, $inc: { version: 1 } },
        { new: true, session },
      )) as InstanceType<typeof GiftRecord>;
      if (!gift)
        throw new AppError(409, 'Gift record changed during verification');
      await writeAudit({
        userId: user.id,
        weddingId,
        action: 'verify',
        module: 'gifts',
        recordId: gift.recordId,
        previousData: previous.toObject(),
        newData: gift.toObject(),
        session,
      });
    });
  } finally {
    await session.endSession();
  }
  sendSuccess(res, 200, 'Gift record verified', gift);
});
