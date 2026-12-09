import { AppError } from '../../middlewares/error-handler.js';
import mongoose from 'mongoose';
import { Wedding } from '../weddings/wedding.model.js';
import { GiftRecord } from '../gifts/gift-record.model.js';
export const reportsService = {
    async summary(weddingId, user) {
        const scope = user.role === 'admin' || user.weddingIds.includes(weddingId) ? { _id: weddingId, archivedAt: null } : { _id: weddingId, archivedAt: null, createdBy: user.id };
        if (!(await Wedding.exists(scope)))
            throw new AppError(404, 'Wedding not found');
        const cash = await GiftRecord.aggregate([
            { $match: { weddingId: new mongoose.Types.ObjectId(weddingId), deletedAt: null, giftType: 'cash' } },
            { $group: { _id: { currency: '$currency', familySide: '$familySide' }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]);
        const physical = await GiftRecord.aggregate([
            { $match: { weddingId: new mongoose.Types.ObjectId(weddingId), deletedAt: null, giftType: 'physical' } },
            { $group: { _id: '$familySide', count: { $sum: 1 } } },
        ]);
        const result = {};
        for (const row of cash)
            result[`${row._id.currency}_${row._id.familySide}`] = { total: row.total.toString(), count: row.count };
        return {
            cash: { USD: { bride: result.USD_bride ?? { total: '0', count: 0 }, groom: result.USD_groom ?? { total: '0', count: 0 } }, KHR: { bride: result.KHR_bride ?? { total: '0', count: 0 }, groom: result.KHR_groom ?? { total: '0', count: 0 } } },
            physical: { bride: physical.find((x) => x._id === 'bride')?.count ?? 0, groom: physical.find((x) => x._id === 'groom')?.count ?? 0 },
            generatedAt: new Date().toISOString(),
        };
    },
    async timeSeries(weddingId, user, period, value) {
        const scope = user.role === 'admin' || user.weddingIds.includes(weddingId) ? { _id: weddingId, archivedAt: null } : { _id: weddingId, archivedAt: null, createdBy: user.id };
        if (!(await Wedding.exists(scope)))
            throw new AppError(404, 'Wedding not found');
        const from = period === 'day' ? new Date(`${value}T00:00:00.000Z`) : new Date(`${value}-01T00:00:00.000Z`);
        if (Number.isNaN(from.getTime()) || (period === 'day' && from.toISOString().slice(0, 10) !== value) || (period === 'month' && from.toISOString().slice(0, 7) !== value))
            throw new AppError(400, `Invalid ${period} value`);
        const to = period === 'day' ? new Date(from.getTime() + 86_400_000) : new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
        const rows = await GiftRecord.aggregate([
            { $match: { weddingId: new mongoose.Types.ObjectId(weddingId), receivedAt: { $gte: from, $lt: to }, deletedAt: null } },
            { $group: { _id: { date: { $dateToString: { format: period === 'day' ? '%Y-%m-%d' : '%Y-%m', date: '$receivedAt', timezone: 'UTC' } }, type: '$giftType', currency: '$currency', familySide: '$familySide' }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
            { $sort: { '_id.date': 1, '_id.currency': 1, '_id.familySide': 1 } },
        ]);
        return rows.map((row) => ({ date: row._id.date, giftType: row._id.type, currency: row._id.currency, familySide: row._id.familySide, total: row._id.type === 'cash' ? row.total.toString() : null, count: row.count }));
    },
};
//# sourceMappingURL=reports.service.js.map