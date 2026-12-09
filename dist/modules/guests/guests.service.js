import { AppError } from '../../middlewares/error-handler.js';
import mongoose from 'mongoose';
import { writeAudit } from '../audit-logs/audit.service.js';
import { Wedding } from '../weddings/wedding.model.js';
import { Guest } from './guest.model.js';
import { WeddingParticipation } from './wedding-participation.model.js';
import { GiftRecord } from '../gifts/gift-record.model.js';
async function assertWedding(weddingId, user) {
    const query = user.role === 'admin' ? { _id: weddingId, archivedAt: null } : { _id: weddingId, archivedAt: null, $or: [{ _id: { $in: user.weddingIds } }, { createdBy: user.id }] };
    if (!(await Wedding.exists(query)))
        throw new AppError(404, 'Wedding not found');
}
export const guestsService = {
    async list(weddingId, user, query) {
        await assertWedding(weddingId, user);
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
        const participationFilter = { weddingId, archivedAt: null };
        if (query.familySide)
            participationFilter.familySide = query.familySide;
        if (query.search) {
            const search = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const matches = await Guest.find({ archivedAt: null, $or: ['khmerName', 'englishName', 'chineseName', 'phone'].map((key) => ({ [key]: { $regex: search, $options: 'i' } })) }).select('_id');
            participationFilter.guestId = { $in: matches.map((x) => x._id) };
        }
        const participations = await WeddingParticipation.find(participationFilter).populate({ path: 'guestId', match: { archivedAt: null } }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit);
        const data = participations.filter((p) => p.guestId);
        const total = await WeddingParticipation.countDocuments(participationFilter);
        return { data, meta: { page, limit, total } };
    },
    async create(weddingId, data, user) {
        await assertWedding(weddingId, user);
        const { familySide, guestType, relationship, ...identity } = data;
        const session = await mongoose.startSession();
        let result;
        try {
            await session.withTransaction(async () => {
                const cleanIdentity = Object.fromEntries(Object.entries(identity).filter(([, value]) => value !== undefined));
                const gender = typeof identity.gender === 'string' ? identity.gender : 'unspecified';
                const guest = new Guest({ ...cleanIdentity, gender, createdBy: user.id });
                await guest.save({ session });
                const participation = new WeddingParticipation({ weddingId, guestId: guest.id, familySide, guestType, ...(relationship !== undefined ? { relationship } : {}), createdBy: user.id });
                await participation.save({ session });
                await writeAudit({ userId: user.id, weddingId, action: 'create', module: 'guests', recordId: guest.id, newData: { guest: guest.toObject(), participation: participation.toObject() }, session });
                result = { ...guest.toObject(), participation: participation.toObject() };
            });
        }
        finally {
            await session.endSession();
        }
        return result;
    },
    async update(weddingId, id, data, user) {
        await assertWedding(weddingId, user);
        const participation = await WeddingParticipation.findOne({ weddingId, guestId: id, archivedAt: null });
        if (!participation)
            throw new AppError(404, 'Guest not found');
        const { familySide, guestType, relationship, ...identity } = data;
        const guest = await Guest.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: identity, $inc: { version: 1 } }, { new: true, runValidators: true });
        if (!guest)
            throw new AppError(404, 'Guest not found');
        await WeddingParticipation.updateOne({ _id: participation.id }, { $set: { ...(familySide ? { familySide } : {}), ...(guestType ? { guestType } : {}), ...(relationship !== undefined ? { relationship } : {}) }, $inc: { version: 1 } });
        await writeAudit({ userId: user.id, weddingId, action: 'update', module: 'guests', recordId: id, newData: data });
        return guest;
    },
    async archive(weddingId, id, user) {
        await assertWedding(weddingId, user);
        const participation = await WeddingParticipation.findOneAndUpdate({ weddingId, guestId: id, archivedAt: null }, { $set: { archivedAt: new Date() } }, { new: true });
        if (!participation)
            throw new AppError(404, 'Guest not found');
        await writeAudit({ userId: user.id, weddingId, action: 'archive', module: 'guests', recordId: id });
        return participation;
    },
    async get(weddingId, id, user) {
        await assertWedding(weddingId, user);
        const participation = await WeddingParticipation.findOne({ weddingId, guestId: id, archivedAt: null }).populate({ path: 'guestId', match: { archivedAt: null } });
        if (!participation?.guestId)
            throw new AppError(404, 'Guest not found');
        return participation;
    },
    async giftHistory(weddingId, id, user) {
        await assertWedding(weddingId, user);
        const participation = await WeddingParticipation.findOne({ weddingId, guestId: id, archivedAt: null });
        if (!participation)
            throw new AppError(404, 'Guest not found');
        const [records, totals] = await Promise.all([
            GiftRecord.find({ weddingId, guestId: id, deletedAt: null }).sort({ receivedAt: -1 }),
            GiftRecord.aggregate([{ $match: { weddingId: new mongoose.Types.ObjectId(weddingId), guestId: new mongoose.Types.ObjectId(id), deletedAt: null } }, { $group: { _id: { type: '$giftType', currency: '$currency' }, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
        ]);
        return { records, totals: { USD: totals.find((x) => x._id.type === 'cash' && x._id.currency === 'USD')?.total?.toString() ?? '0', KHR: totals.find((x) => x._id.type === 'cash' && x._id.currency === 'KHR')?.total?.toString() ?? '0', physicalCount: totals.filter((x) => x._id.type === 'physical').reduce((n, x) => n + x.count, 0) } };
    },
    async addParticipation(weddingId, guestId, data, user) {
        await assertWedding(weddingId, user);
        if (!(await Guest.exists({ _id: guestId, archivedAt: null })))
            throw new AppError(404, 'Guest not found');
        const session = await mongoose.startSession();
        let participation;
        try {
            await session.withTransaction(async () => {
                participation = new WeddingParticipation({ ...data, ...(data.relationship !== undefined ? { relationship: data.relationship } : {}), weddingId, guestId, createdBy: user.id });
                await participation.save({ session });
                await writeAudit({ userId: user.id, weddingId, action: 'participation_create', module: 'guests', recordId: guestId, newData: participation.toObject(), session });
            });
        }
        finally {
            await session.endSession();
        }
        return participation;
    },
};
//# sourceMappingURL=guests.service.js.map