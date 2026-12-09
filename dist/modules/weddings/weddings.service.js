import { AppError } from '../../middlewares/error-handler.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import { Wedding } from './wedding.model.js';
import { weddingRepository } from './wedding.repository.js';
import { WeddingParticipation } from '../guests/wedding-participation.model.js';
import { GiftRecord } from '../gifts/gift-record.model.js';
import { reportsService } from '../reports/reports.service.js';
import { User } from '../users/user.model.js';
function weddingForRole(wedding, role) {
    const data = wedding.toObject();
    if (role === 'staff' || role === 'accountant')
        for (const side of ['groom', 'bride'])
            if (data[side]) {
                delete data[side].phone;
                delete data[side].address;
                delete data[side].photo;
            }
    return data;
}
export const weddingsService = {
    async list(user, query) {
        const filter = { archivedAt: null };
        if (user.role !== 'admin')
            filter.$and = [
                { $or: [{ _id: { $in: user.weddingIds } }, { createdBy: user.id }] },
            ];
        if (query.status)
            filter.status = query.status;
        if (query.from || query.to)
            filter.weddingDate = {
                ...(query.from ? { $gte: new Date(String(query.from)) } : {}),
                ...(query.to ? { $lte: new Date(String(query.to)) } : {}),
            };
        if (query.search) {
            const escaped = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const clauses = filter.$and ?? [];
            clauses.push({
                $or: [
                    'groomNameKh',
                    'groomNameEn',
                    'brideNameKh',
                    'brideNameEn',
                    'venue',
                ].map((field) => ({ [field]: { $regex: escaped, $options: 'i' } })),
            });
            filter.$and = clauses;
        }
        const page = Math.max(1, Number(query.page) || 1);
        const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
        const [data, total] = await Promise.all([
            weddingRepository.list(filter, page, limit),
            weddingRepository.count(filter),
        ]);
        return {
            data: data.map((wedding) => weddingForRole(wedding, user.role)),
            meta: { page, limit, total },
        };
    },
    async get(id, user) {
        if (user.role !== 'admin' &&
            !user.weddingIds.includes(id) &&
            !(await Wedding.exists({ _id: id, createdBy: user.id })))
            throw new AppError(404, 'Wedding not found');
        const wedding = await Wedding.findOne({ _id: id, archivedAt: null });
        if (!wedding)
            throw new AppError(404, 'Wedding not found');
        return weddingForRole(wedding, user.role);
    },
    async statistics(id, user) {
        const wedding = await this.get(id, user);
        const [guestCount, giftCount, financial] = await Promise.all([
            WeddingParticipation.countDocuments({ weddingId: id, archivedAt: null }),
            GiftRecord.countDocuments({ weddingId: id, deletedAt: null }),
            reportsService.summary(id, user),
        ]);
        return { weddingId: wedding.id, guestCount, giftCount, financial };
    },
    async create(input, user) {
        if (user.role !== 'admin' &&
            [
                'groom',
                'bride',
                'ownersArchivedAt',
                'groomNameKh',
                'groomNameEn',
                'groomNameZh',
                'brideNameKh',
                'brideNameEn',
                'brideNameZh',
            ].some((key) => key in input))
            throw new AppError(403, 'Only administrators can assign wedding owners');
        const wedding = await Wedding.create({ ...input, createdBy: user.id });
        await writeAudit({
            userId: user.id,
            weddingId: wedding.id,
            action: 'create',
            module: 'weddings',
            recordId: wedding.id,
            newData: wedding.toObject(),
        });
        return wedding;
    },
    async createForOwner(input, user) {
        if (user.accountType !== 'weddingOwner')
            throw new AppError(403, 'Only Wedding Owner accounts can create a wedding this way');
        const wedding = await Wedding.create({
            ...input,
            status: 'upcoming',
            createdBy: user.id,
        });
        const assigned = await User.updateOne({ _id: user.id, accountType: 'weddingOwner' }, { $addToSet: { weddingIds: wedding._id } });
        if (assigned.matchedCount !== 1) {
            await Wedding.deleteOne({ _id: wedding._id, createdBy: user.id });
            throw new AppError(403, 'Wedding Owner account is unavailable');
        }
        await writeAudit({
            userId: user.id,
            weddingId: wedding.id,
            action: 'create',
            module: 'weddings',
            recordId: wedding.id,
            newData: wedding.toObject(),
        });
        return wedding;
    },
    async update(id, input, user) {
        if (user.role !== 'admin' &&
            !user.weddingIds.includes(id) &&
            !(await Wedding.exists({ _id: id, createdBy: user.id })))
            throw new AppError(404, 'Wedding not found');
        if (user.role !== 'admin' &&
            [
                'groom',
                'bride',
                'ownersArchivedAt',
                'groomNameKh',
                'groomNameEn',
                'groomNameZh',
                'brideNameKh',
                'brideNameEn',
                'brideNameZh',
            ].some((key) => key in input))
            throw new AppError(403, 'Only administrators can edit wedding owners');
        const version = input.version;
        const current = await Wedding.findOneAndUpdate({ _id: id, archivedAt: null, version }, {
            $set: Object.fromEntries(Object.entries(input).filter(([k]) => k !== 'version')),
            $inc: { version: 1 },
        }, { new: true, runValidators: true });
        if (!current) {
            if (!(await Wedding.exists({ _id: id, archivedAt: null })))
                throw new AppError(404, 'Wedding not found');
            throw new AppError(409, 'Wedding was modified; reload and retry');
        }
        await writeAudit({
            userId: user.id,
            weddingId: id,
            action: 'update',
            module: 'weddings',
            recordId: id,
            newData: current.toObject(),
        });
        return current;
    },
    async updateOwners(id, input, user) {
        if (user.role !== 'admin')
            throw new AppError(403, 'Only administrators can manage wedding owners');
        const current = await Wedding.findOne({ _id: id, archivedAt: null });
        if (!current)
            throw new AppError(404, 'Wedding not found');
        if (current.version !== input.version)
            throw new AppError(409, 'Wedding was modified; reload and retry');
        const previousData = {
            groom: current.groom ? { ...current.groom } : {},
            bride: current.bride ? { ...current.bride } : {},
        };
        const updated = await Wedding.findOneAndUpdate({ _id: id, archivedAt: null, version: input.version }, {
            $set: {
                groom: input.groom,
                bride: input.bride,
                ownersArchivedAt: null,
            },
            $inc: { version: 1 },
        }, { new: true, runValidators: true });
        if (!updated)
            throw new AppError(409, 'Wedding was modified; reload and retry');
        const newData = {
            groom: updated.groom ? { ...updated.groom } : {},
            bride: updated.bride ? { ...updated.bride } : {},
        };
        await writeAudit({
            userId: user.id,
            weddingId: id,
            action: 'update_owners',
            module: 'wedding_owners',
            recordId: id,
            previousData,
            newData,
        });
        return updated;
    },
    async archiveOwners(id, user, restore = false) {
        if (user.role !== 'admin')
            throw new AppError(403, 'Only administrators can manage wedding owners');
        const current = await Wedding.findOne({ _id: id, archivedAt: null });
        if (!current)
            throw new AppError(404, 'Wedding not found');
        const previousData = {
            groom: current.groom,
            bride: current.bride,
            ownersArchivedAt: current.ownersArchivedAt,
        };
        const ownersArchivedAt = restore ? null : new Date();
        const updated = await Wedding.findOneAndUpdate({ _id: id, archivedAt: null, version: current.version }, { $set: { ownersArchivedAt }, $inc: { version: 1 } }, { new: true });
        if (!updated)
            throw new AppError(409, 'Wedding was modified; reload and retry');
        await writeAudit({
            userId: user.id,
            weddingId: id,
            action: restore ? 'restore_owners' : 'archive_owners',
            module: 'wedding_owners',
            recordId: id,
            previousData,
            newData: {
                groom: updated.groom,
                bride: updated.bride,
                ownersArchivedAt: updated.ownersArchivedAt,
            },
        });
        return updated;
    },
    async archive(id, user) {
        if (user.role !== 'admin' &&
            !user.weddingIds.includes(id) &&
            !(await Wedding.exists({ _id: id, createdBy: user.id })))
            throw new AppError(404, 'Wedding not found');
        const wedding = await Wedding.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: { archivedAt: new Date() } }, { new: true });
        if (!wedding)
            throw new AppError(404, 'Wedding not found');
        await writeAudit({
            userId: user.id,
            weddingId: id,
            action: 'archive',
            module: 'weddings',
            recordId: id,
        });
        return wedding;
    },
};
//# sourceMappingURL=weddings.service.js.map