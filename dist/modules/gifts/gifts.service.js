import mongoose from 'mongoose';
import { AppError } from '../../middlewares/error-handler.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import { Wedding } from '../weddings/wedding.model.js';
import { WeddingParticipation } from '../guests/wedding-participation.model.js';
import { GiftRecord } from './gift-record.model.js';
export async function canAccessWedding(weddingId, user) {
    const q = user.role === 'admin'
        ? { _id: weddingId, archivedAt: null }
        : {
            _id: weddingId,
            archivedAt: null,
            $or: [{ _id: { $in: user.weddingIds } }, { createdBy: user.id }],
        };
    if (!(await Wedding.exists(q)))
        throw new AppError(404, 'Wedding not found');
}
export const giftsService = {
    async list(weddingId, user, query) {
        await canAccessWedding(weddingId, user);
        const filter = { weddingId, deletedAt: null };
        for (const key of [
            'familySide',
            'giftType',
            'currency',
            'guestId',
        ])
            if (query[key])
                filter[key] = query[key];
        if (query.from || query.to)
            filter.receivedAt = {
                ...(query.from ? { $gte: new Date(String(query.from)) } : {}),
                ...(query.to ? { $lte: new Date(String(query.to)) } : {}),
            };
        if (query.envelopeNumber)
            filter.envelopeNumber = String(query.envelopeNumber);
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
        const [data, total] = await Promise.all([
            GiftRecord.find(filter)
                .populate('guestId', 'khmerName englishName chineseName phone')
                .sort({ receivedAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            GiftRecord.countDocuments(filter),
        ]);
        return { data, meta: { page, limit, total } };
    },
    async create(weddingId, input, user) {
        await canAccessWedding(weddingId, user);
        const session = await mongoose.startSession();
        let gift;
        try {
            await session.withTransaction(async () => {
                const participation = await WeddingParticipation.findOne({
                    weddingId,
                    guestId: new mongoose.Types.ObjectId(String(input.guestId)),
                    archivedAt: null,
                }).session(session);
                if (!participation)
                    throw new AppError(422, 'Guest is not participating in this wedding');
                if (input.familySide !== participation.familySide)
                    throw new AppError(422, 'Family side must match the guest participation');
                gift = new GiftRecord({
                    ...input,
                    weddingId,
                    participationId: participation.id,
                    familySide: participation.familySide,
                    recordedBy: user.id,
                    ...(input.giftType === 'cash'
                        ? {}
                        : { amount: null, currency: null }),
                });
                await gift.save({ session });
                await writeAudit({
                    userId: user.id,
                    weddingId,
                    action: 'create',
                    module: 'gifts',
                    recordId: gift.recordId,
                    newData: gift.toObject(),
                    session,
                });
            });
        }
        finally {
            await session.endSession();
        }
        return gift;
    },
    async get(weddingId, recordId, user) {
        await canAccessWedding(weddingId, user);
        const gift = await GiftRecord.findOne({ weddingId, recordId }).populate('guestId');
        if (!gift)
            throw new AppError(404, 'Gift record not found');
        return gift;
    },
    async update(weddingId, recordId, input, user) {
        await canAccessWedding(weddingId, user);
        const version = input.version;
        const data = { ...input };
        delete data.version;
        const session = await mongoose.startSession();
        let gift;
        try {
            await session.withTransaction(async () => {
                const previous = await GiftRecord.findOne({
                    weddingId,
                    recordId,
                    deletedAt: null,
                    version,
                }).session(session);
                if (!previous) {
                    if (!(await GiftRecord.exists({
                        weddingId,
                        recordId,
                        deletedAt: null,
                    }).session(session)))
                        throw new AppError(404, 'Gift record not found');
                    throw new AppError(409, 'Gift was changed on another device; reload and resolve the conflict');
                }
                if (previous.giftType === 'physical' &&
                    ('amount' in data || 'currency' in data))
                    throw new AppError(422, 'Physical gifts cannot have a cash amount or currency');
                if (previous.giftType === 'physical' && data.description === null)
                    throw new AppError(422, 'Physical gifts require a description');
                if (previous.giftType === 'cash' &&
                    data.amount !== undefined &&
                    Number(data.amount) <= 0)
                    throw new AppError(422, 'Cash amount must be positive');
                if (data.amount !== undefined)
                    data.amount = mongoose.Types.Decimal128.fromString(String(data.amount));
                gift = (await GiftRecord.findOneAndUpdate({ weddingId, recordId, deletedAt: null, version }, { $set: data, $inc: { version: 1 } }, { new: true, runValidators: true, session }));
                if (!gift)
                    throw new AppError(409, 'Gift was changed on another device; reload and resolve the conflict');
                await writeAudit({
                    userId: user.id,
                    weddingId,
                    action: 'update',
                    module: 'gifts',
                    recordId,
                    previousData: previous.toObject(),
                    newData: gift.toObject(),
                    session,
                });
            });
        }
        finally {
            await session.endSession();
        }
        return gift;
    },
    async remove(weddingId, recordId, version, user) {
        await canAccessWedding(weddingId, user);
        const session = await mongoose.startSession();
        let gift;
        try {
            await session.withTransaction(async () => {
                const previous = await GiftRecord.findOne({
                    weddingId,
                    recordId,
                    deletedAt: null,
                    version,
                }).session(session);
                if (!previous) {
                    if (!(await GiftRecord.exists({
                        weddingId,
                        recordId,
                        deletedAt: null,
                    }).session(session)))
                        throw new AppError(404, 'Gift record not found');
                    throw new AppError(409, 'Gift was changed on another device; reload and resolve the conflict');
                }
                gift = (await GiftRecord.findOneAndUpdate({ weddingId, recordId, deletedAt: null, version }, { $set: { deletedAt: new Date() }, $inc: { version: 1 } }, { new: true, session }));
                await writeAudit({
                    userId: user.id,
                    weddingId,
                    action: 'soft_delete',
                    module: 'gifts',
                    recordId,
                    previousData: previous.toObject(),
                    newData: gift.toObject(),
                    session,
                });
            });
        }
        finally {
            await session.endSession();
        }
        return gift;
    },
    async restore(weddingId, recordId, version, user) {
        await canAccessWedding(weddingId, user);
        const session = await mongoose.startSession();
        let gift;
        try {
            await session.withTransaction(async () => {
                const previous = await GiftRecord.findOne({
                    weddingId,
                    recordId,
                    deletedAt: { $ne: null },
                    version,
                }).session(session);
                if (!previous) {
                    if (!(await GiftRecord.exists({
                        weddingId,
                        recordId,
                        deletedAt: { $ne: null },
                    }).session(session)))
                        throw new AppError(404, 'Deleted gift record not found');
                    throw new AppError(409, 'Gift was changed on another device; reload and resolve the conflict');
                }
                gift = (await GiftRecord.findOneAndUpdate({ weddingId, recordId, deletedAt: { $ne: null }, version }, { $set: { deletedAt: null }, $inc: { version: 1 } }, { new: true, session }));
                await writeAudit({
                    userId: user.id,
                    weddingId,
                    action: 'restore',
                    module: 'gifts',
                    recordId,
                    previousData: previous.toObject(),
                    newData: gift.toObject(),
                    session,
                });
            });
        }
        finally {
            await session.endSession();
        }
        return gift;
    },
};
//# sourceMappingURL=gifts.service.js.map