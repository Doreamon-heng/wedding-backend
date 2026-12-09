import { AppError } from '../../middlewares/error-handler.js';
import { giftsService } from '../gifts/gifts.service.js';
import { GiftRecord } from '../gifts/gift-record.model.js';
import mongoose from 'mongoose';

export const transactionsService = {
  async ledger(weddingId: string, user: { id: string; role: string; weddingIds: string[] }, query: Record<string, unknown>) {
    const result = await giftsService.list(weddingId, user, { ...query, giftType: 'cash' });
    if (query.currency && !['USD','KHR'].includes(String(query.currency))) throw new AppError(400, 'Currency must be USD or KHR');
    return result;
  },
  async guestContribution(weddingId: string, guestId: string, user: { id: string; role: string; weddingIds: string[] }) {
    const result = await giftsService.list(weddingId, user, { guestId, giftType: 'cash', limit: 100 });
    const gifts = result.data;
    const amounts = { USD: '0', KHR: '0' };
    for (const currency of ['USD','KHR'] as const) {
      const rows = await GiftRecord.aggregate([{ $match: { weddingId: new mongoose.Types.ObjectId(weddingId), guestId: new mongoose.Types.ObjectId(guestId), currency, giftType: 'cash', deletedAt: null } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
      amounts[currency] = rows[0]?.total?.toString() ?? '0';
    }
    return { gifts, totals: amounts };
  },
};
