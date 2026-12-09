import mongoose from 'mongoose';
import { AppError } from '../../middlewares/error-handler.js';
import { GiftRecord } from '../gifts/gift-record.model.js';
import { Wedding } from '../weddings/wedding.model.js';
import { WeddingParticipation } from '../guests/wedding-participation.model.js';
import { Guest } from '../guests/guest.model.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import { SyncOperation } from './sync-operation.model.js';
import { createGiftSchema, updateGiftSchema } from '../gifts/gifts.validation.js';
import { createGuestSchema, updateGuestSchema } from '../guests/guests.validation.js';
import { createWeddingSchema, updateWeddingSchema } from '../weddings/weddings.validation.js';
import { ZodError } from 'zod';
async function assertAccess(weddingId, user, session) {
    const filter = user.role === 'admin' ? { _id: weddingId, archivedAt: null } : { _id: weddingId, archivedAt: null, $or: [{ _id: { $in: user.weddingIds } }, { createdBy: user.id }] };
    if (!(await Wedding.exists(filter).session(session ?? null)))
        throw new AppError(404, 'Wedding not found');
}
export const syncService = {
    async push(operations, user) {
        const accepted = [];
        const rejected = [];
        const conflicts = [];
        for (const op of operations) {
            const prior = await SyncOperation.findOne({ userId: user.id, idempotencyKey: op.idempotencyKey });
            if (prior && !(prior.status === 'rejected' && prior.retryable)) {
                (prior.status === 'accepted' ? accepted : prior.status === 'conflict' ? conflicts : rejected).push(prior);
                continue;
            }
            if (prior?.retryable)
                await SyncOperation.deleteOne({ _id: prior._id, status: 'rejected', retryable: true });
            const session = await mongoose.startSession();
            let outcome;
            try {
                await session.withTransaction(async () => {
                    let gift;
                    let operationResult;
                    if (op.module === 'weddings') {
                        if (!['admin', 'manager'].includes(user.role))
                            throw new AppError(403, 'Wedding write is not permitted');
                        const ownerFields = ['groom', 'bride', 'ownersArchivedAt', 'groomNameKh', 'groomNameEn', 'groomNameZh', 'brideNameKh', 'brideNameEn', 'brideNameZh'];
                        if (user.role !== 'admin' && ownerFields.some((field) => field in op.payload))
                            throw new AppError(403, 'Only administrators can manage wedding owners');
                        if (op.action === 'create') {
                            const fields = createWeddingSchema.parse({ body: op.payload }).body;
                            gift = new Wedding({ ...fields, _id: new mongoose.Types.ObjectId(op.recordId), createdBy: user.id });
                            await gift.save({ session });
                        }
                        else {
                            await assertAccess(op.weddingId, user, session);
                            const current = await Wedding.findOne({ _id: op.recordId, archivedAt: null }).session(session);
                            if (!current)
                                throw new AppError(404, 'Wedding not found');
                            if (current.version !== op.baseVersion) {
                                await SyncOperation.create([{ userId: user.id, idempotencyKey: op.idempotencyKey, operationId: op.operationId, module: op.module, action: op.action, weddingId: op.weddingId, recordId: op.recordId, status: 'conflict', serverVersion: current.version, result: current.toObject(), error: 'Wedding changed after the local copy was downloaded' }], { session });
                                outcome = { kind: 'conflict', value: { operationId: op.operationId, recordId: op.recordId, serverVersion: current.version, serverRecord: current } };
                                return;
                            }
                            if (op.action === 'delete') {
                                current.archivedAt = new Date();
                                current.increment();
                                await current.save({ session });
                                gift = current;
                            }
                            else {
                                const updateData = updateWeddingSchema.parse({ params: { id: op.recordId }, body: { ...op.payload, version: op.baseVersion } }).body;
                                for (const [key, value] of Object.entries(updateData))
                                    if (key !== 'version')
                                        current.set(key, value);
                                current.increment();
                                await current.save({ session });
                                gift = current;
                            }
                        }
                    }
                    else if (op.module === 'guests') {
                        if (!['admin', 'manager', 'staff'].includes(user.role))
                            throw new AppError(403, 'Guest write is not permitted');
                        await assertAccess(op.weddingId, user, session);
                        const guestId = new mongoose.Types.ObjectId(op.recordId);
                        if (op.action === 'create') {
                            const data = createGuestSchema.parse({ params: { weddingId: op.weddingId }, body: op.payload }).body;
                            const { familySide, guestType, relationship, ...identity } = data;
                            const created = new Guest({ ...identity, gender: identity.gender ?? 'unspecified', _id: guestId, createdBy: user.id });
                            await created.save({ session });
                            const participation = new WeddingParticipation({ weddingId: op.weddingId, guestId, familySide, guestType, ...(relationship !== undefined ? { relationship } : {}), createdBy: user.id });
                            await participation.save({ session });
                            gift = created;
                            operationResult = { guest: created.toObject(), participation: participation.toObject() };
                        }
                        else {
                            const current = await Guest.findOne({ _id: guestId, archivedAt: null }).session(session);
                            const participation = await WeddingParticipation.findOne({ weddingId: op.weddingId, guestId, archivedAt: null }).session(session);
                            if (!current || !participation)
                                throw new AppError(404, 'Guest participation not found');
                            const expectedVersion = op.action === 'delete' ? (op.participationVersion ?? op.baseVersion) : op.baseVersion;
                            const actualVersion = op.action === 'delete' ? participation.version : current.version;
                            if (actualVersion !== expectedVersion) {
                                const serverRecord = op.action === 'delete' ? participation : current;
                                await SyncOperation.create([{ userId: user.id, idempotencyKey: op.idempotencyKey, operationId: op.operationId, module: op.module, action: op.action, weddingId: op.weddingId, recordId: op.recordId, status: 'conflict', serverVersion: actualVersion, result: serverRecord.toObject(), error: 'Guest data changed after the local copy was downloaded' }], { session });
                                outcome = { kind: 'conflict', value: { operationId: op.operationId, recordId: op.recordId, serverVersion: actualVersion, serverRecord } };
                                return;
                            }
                            if (op.action === 'delete') {
                                participation.archivedAt = new Date();
                                participation.increment();
                                await participation.save({ session });
                                gift = participation;
                            }
                            else {
                                const data = updateGuestSchema.parse({ params: { weddingId: op.weddingId, id: op.recordId }, body: op.payload }).body;
                                const { familySide, guestType, relationship, ...identity } = data;
                                current.set(identity);
                                current.increment();
                                await current.save({ session });
                                if (familySide || guestType || relationship !== undefined) {
                                    if (familySide)
                                        participation.familySide = familySide;
                                    if (guestType)
                                        participation.guestType = guestType;
                                    if (relationship !== undefined)
                                        participation.relationship = relationship;
                                    participation.increment();
                                    await participation.save({ session });
                                }
                                gift = current;
                                operationResult = { guest: current.toObject(), participation: participation.toObject() };
                            }
                        }
                        operationResult ??= gift.toObject();
                    }
                    else {
                        if (!['admin', 'manager', 'staff'].includes(user.role))
                            throw new AppError(403, 'Gift write is not permitted');
                        await assertAccess(op.weddingId, user, session);
                        if (op.action === 'create') {
                            if (op.payload.recordId !== op.recordId)
                                throw new AppError(422, 'Operation and gift record IDs do not match');
                            const createFields = new Set(['guestId', 'envelopeNumber', 'giftType', 'amount', 'currency', 'description', 'receivedAt', 'notes', 'familySide', 'recordId']);
                            if (Object.keys(op.payload).some((key) => !createFields.has(key)))
                                throw new AppError(422, 'Gift create payload contains unsupported fields');
                            const createData = createGiftSchema.parse({ params: { weddingId: op.weddingId }, body: op.payload }).body;
                            const participation = await WeddingParticipation.findOne({ weddingId: op.weddingId, guestId: createData.guestId, archivedAt: null }).session(session);
                            if (!participation)
                                throw new AppError(422, 'Guest is not participating in this wedding');
                            if (createData.familySide !== participation.familySide)
                                throw new AppError(422, 'Family side must match the guest participation');
                            gift = new GiftRecord({ ...createData, recordId: op.recordId, weddingId: op.weddingId, participationId: participation.id, familySide: participation.familySide, recordedBy: user.id });
                            await gift.save({ session });
                        }
                        else {
                            const current = await GiftRecord.findOne({ weddingId: op.weddingId, recordId: op.recordId, deletedAt: null }).session(session);
                            if (!current)
                                throw new AppError(404, 'Gift record not found');
                            if (current.version !== op.baseVersion) {
                                await SyncOperation.create([{ userId: user.id, idempotencyKey: op.idempotencyKey, operationId: op.operationId, module: op.module, action: op.action, weddingId: op.weddingId, recordId: op.recordId, status: 'conflict', serverVersion: current.version, result: { ...current.toObject(), weddingId: op.weddingId }, error: 'The server record changed after the local copy was downloaded' }], { session });
                                outcome = { kind: 'conflict', value: { operationId: op.operationId, recordId: op.recordId, serverVersion: current.version, serverRecord: current } };
                                return;
                            }
                            if (op.action === 'delete') {
                                current.deletedAt = new Date();
                                current.increment();
                                await current.save({ session });
                                gift = current;
                            }
                            else {
                                if (current.giftType === 'physical' && ('amount' in op.payload || 'currency' in op.payload || op.payload.description === null || op.payload.description === ''))
                                    throw new AppError(422, 'Physical gift updates require a description and cannot include cash fields');
                                if (current.giftType === 'cash' && op.payload.amount !== undefined && Number(op.payload.amount) <= 0)
                                    throw new AppError(422, 'Cash amount must be positive');
                                const allowed = ['envelopeNumber', 'receivedAt', 'amount', 'currency', 'description', 'notes'];
                                if (Object.keys(op.payload).some((key) => !allowed.includes(key)))
                                    throw new AppError(422, 'Gift update payload contains unsupported fields');
                                const updateData = updateGiftSchema.parse({ params: { weddingId: op.weddingId, recordId: op.recordId }, body: { ...op.payload, version: op.baseVersion } }).body;
                                for (const [key, value] of Object.entries(updateData))
                                    if (key !== 'version')
                                        current.set(key, value);
                                current.increment();
                                await current.save({ session });
                                gift = current;
                            }
                        }
                    }
                    operationResult ??= gift.toObject();
                    await writeAudit({ userId: user.id, weddingId: op.weddingId, action: `sync_${op.action}`, module: op.module, recordId: op.recordId, newData: operationResult, session });
                    await SyncOperation.create([{ userId: user.id, idempotencyKey: op.idempotencyKey, operationId: op.operationId, module: op.module, action: op.action, weddingId: op.weddingId, recordId: op.recordId, status: 'accepted', serverVersion: gift.version, result: operationResult }], { session });
                    outcome = { kind: 'accepted', value: { operationId: op.operationId, recordId: op.recordId, serverVersion: gift.version, record: operationResult } };
                });
                if (outcome?.kind === 'accepted')
                    accepted.push(outcome.value);
                else if (outcome)
                    conflicts.push(outcome.value);
            }
            catch (error) {
                const message = error instanceof AppError ? error.message : 'Operation rejected';
                const retryable = !(error instanceof AppError) && !(error instanceof ZodError) && !(typeof error === 'object' && error !== null && 'code' in error && error.code === 11000);
                const rejectedResult = { operationId: op.operationId, recordId: op.recordId, message };
                try {
                    await SyncOperation.create({ userId: user.id, idempotencyKey: op.idempotencyKey, operationId: op.operationId, module: op.module, action: op.action, weddingId: op.weddingId, recordId: op.recordId, status: 'rejected', error: message, retryable });
                }
                catch { /* A concurrent retry may already have stored this idempotency key. */ }
                const saved = await SyncOperation.findOne({ userId: user.id, idempotencyKey: op.idempotencyKey });
                if (saved?.status === 'accepted')
                    accepted.push(saved);
                else if (saved?.status === 'conflict')
                    conflicts.push(saved);
                else
                    rejected.push(rejectedResult);
            }
            finally {
                await session.endSession();
            }
        }
        return { accepted, rejected, conflicts };
    },
    async pull(user, cursor, limit) {
        const types = ['gifts', 'guests', 'participations', 'weddings'];
        let after;
        if (cursor) {
            try {
                const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
                after = { time: new Date(decoded.t), id: decoded.id, type: decoded.type };
                if (Number.isNaN(after.time.getTime()) || !types.includes(after.type))
                    throw new Error();
            }
            catch {
                throw new AppError(400, 'Invalid synchronization cursor');
            }
        }
        const weddingFilter = user.role === 'admin' ? {} : { $or: [{ _id: { $in: user.weddingIds } }, { createdBy: user.id }] };
        const weddings = await Wedding.find(weddingFilter).select('_id');
        const weddingIds = weddings.map((w) => w._id);
        const participationRows = await WeddingParticipation.find({ weddingId: { $in: weddingIds }, archivedAt: null }).select('guestId');
        const guestIds = [...new Set(participationRows.map((x) => String(x.guestId)))];
        const cursorFilter = (type) => {
            if (!after)
                return {};
            if (type > after.type)
                return { updatedAt: { $gte: after.time } };
            if (type < after.type)
                return { updatedAt: { $gt: after.time } };
            if (!mongoose.isValidObjectId(after.id))
                return { updatedAt: { $gt: after.time } };
            return { $or: [{ updatedAt: { $gt: after.time } }, { updatedAt: after.time, _id: { $gt: new mongoose.Types.ObjectId(after.id) } }] };
        };
        const take = limit + 1;
        const [giftRows, guestRows, participationChanges, weddingRows] = await Promise.all([
            GiftRecord.find({ $and: [{ weddingId: { $in: weddingIds } }, cursorFilter('gifts')] }).sort({ updatedAt: 1, _id: 1 }).limit(take),
            Guest.find({ $and: [{ _id: { $in: guestIds } }, cursorFilter('guests')] }).sort({ updatedAt: 1, _id: 1 }).limit(take),
            WeddingParticipation.find({ $and: [{ weddingId: { $in: weddingIds } }, cursorFilter('participations')] }).sort({ updatedAt: 1, _id: 1 }).limit(take),
            Wedding.find({ $and: [{ _id: { $in: weddingIds } }, cursorFilter('weddings')] }).sort({ updatedAt: 1, _id: 1 }).limit(take),
        ]);
        const changes = [
            ...giftRows.map((record) => ({ entityType: 'gifts', id: String(record._id), updatedAt: record.updatedAt, data: record })),
            ...guestRows.map((record) => ({ entityType: 'guests', id: String(record._id), updatedAt: record.updatedAt, data: record })),
            ...participationChanges.map((record) => ({ entityType: 'participations', id: String(record._id), updatedAt: record.updatedAt, data: record })),
            ...weddingRows.map((record) => {
                const data = record.toObject();
                if (user.role === 'staff' || user.role === 'accountant')
                    for (const side of ['groom', 'bride'])
                        if (data[side]) {
                            delete data[side].phone;
                            delete data[side].address;
                            delete data[side].photo;
                        }
                return { entityType: 'weddings', id: String(record._id), updatedAt: record.updatedAt, data };
            }),
        ].filter((change) => !after || change.updatedAt > after.time || (change.updatedAt.getTime() === after.time.getTime() && (change.entityType > after.type || (change.entityType === after.type && change.id > after.id))))
            .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime() || a.entityType.localeCompare(b.entityType) || a.id.localeCompare(b.id));
        const hasMore = changes.length > limit;
        const page = changes.slice(0, limit);
        const last = page.at(-1);
        const nextCursor = last ? Buffer.from(JSON.stringify({ t: last.updatedAt.toISOString(), id: last.id, type: last.entityType }), 'utf8').toString('base64url') : cursor ?? null;
        return { changes: page, nextCursor, hasMore };
    },
    async status(userId) {
        const [lastOperation, counts] = await Promise.all([SyncOperation.findOne({ userId }).sort({ updatedAt: -1 }), SyncOperation.aggregate([{ $match: { userId: new mongoose.Types.ObjectId(userId) } }, { $group: { _id: '$status', count: { $sum: 1 } } }])]);
        return { lastOperationAt: lastOperation?.updatedAt ?? null, pendingConflicts: counts.find((c) => c._id === 'conflict')?.count ?? 0, rejectedOperations: counts.find((c) => c._id === 'rejected')?.count ?? 0 };
    },
    async resolve(user, operationId, resolution, payload, baseVersion) {
        const session = await mongoose.startSession();
        let resolvedAt;
        try {
            await session.withTransaction(async () => {
                const operation = await SyncOperation.findOne({ userId: user.id, operationId, status: 'conflict', resolvedAt: null }).session(session);
                if (!operation)
                    throw new AppError(404, 'Unresolved conflict not found');
                await assertAccess(String(operation.weddingId), user, session);
                const now = new Date();
                if (resolution === 'use_client') {
                    if (baseVersion === undefined)
                        throw new AppError(422, 'Client resolution requires the latest server version');
                    if (operation.module === 'gifts') {
                        if (!payload)
                            throw new AppError(422, 'Client resolution requires a payload');
                        const existing = await GiftRecord.findOne({ weddingId: operation.weddingId, recordId: operation.recordId, version: baseVersion, deletedAt: null }).session(session);
                        if (!existing)
                            throw new AppError(409, 'Server record changed again; pull the latest version');
                        let updated;
                        if (operation.action === 'delete') {
                            existing.deletedAt = now;
                            existing.increment();
                            await existing.save({ session });
                            updated = existing;
                        }
                        else {
                            const updateData = updateGiftSchema.parse({ params: { weddingId: String(operation.weddingId), recordId: operation.recordId }, body: { ...payload, version: baseVersion } }).body;
                            if (existing.giftType === 'physical' && ('amount' in updateData || 'currency' in updateData || updateData.description === null))
                                throw new AppError(422, 'Physical gifts cannot include cash fields and must retain a description');
                            if (existing.giftType === 'cash' && updateData.amount !== undefined && Number(updateData.amount) <= 0)
                                throw new AppError(422, 'Cash amount must be positive');
                            for (const [key, value] of Object.entries(updateData))
                                if (key !== 'version')
                                    existing.set(key, value);
                            existing.increment();
                            await existing.save({ session });
                            updated = existing;
                        }
                        await writeAudit({ userId: user.id, weddingId: String(updated.weddingId), action: 'sync_conflict_resolved_client', module: 'gifts', recordId: updated.recordId, newData: updated.toObject(), session });
                    }
                    else if (operation.module === 'weddings') {
                        if (user.role !== 'admin' && payload && ['groom', 'bride', 'ownersArchivedAt', 'groomNameKh', 'groomNameEn', 'groomNameZh', 'brideNameKh', 'brideNameEn', 'brideNameZh'].some((field) => field in payload))
                            throw new AppError(403, 'Only administrators can manage wedding owners');
                        const existing = await Wedding.findOne({ _id: operation.recordId, version: baseVersion, archivedAt: null }).session(session);
                        if (!existing)
                            throw new AppError(409, 'Server record changed again; pull the latest version');
                        if (operation.action === 'delete')
                            existing.archivedAt = now;
                        else {
                            const updateData = updateWeddingSchema.parse({ params: { id: operation.recordId }, body: { ...(payload ?? {}), version: baseVersion } }).body;
                            for (const [key, value] of Object.entries(updateData))
                                if (key !== 'version')
                                    existing.set(key, value);
                        }
                        existing.increment();
                        await existing.save({ session });
                        await writeAudit({ userId: user.id, weddingId: operation.recordId, action: 'sync_conflict_resolved_client', module: 'weddings', recordId: operation.recordId, newData: existing.toObject(), session });
                    }
                    else {
                        const guestId = new mongoose.Types.ObjectId(operation.recordId);
                        const existing = await Guest.findOne({ _id: guestId, ...(operation.action === 'delete' ? {} : { version: baseVersion }), archivedAt: null }).session(session);
                        const participation = await WeddingParticipation.findOne({ weddingId: operation.weddingId, guestId, archivedAt: null }).session(session);
                        if (!existing || !participation)
                            throw new AppError(409, 'Guest changed or left this wedding; pull the latest version');
                        if (operation.action === 'delete') {
                            if (participation.version !== baseVersion)
                                throw new AppError(409, 'Guest participation changed; pull the latest version');
                            participation.archivedAt = now;
                            participation.increment();
                            await participation.save({ session });
                        }
                        else {
                            const data = updateGuestSchema.parse({ params: { weddingId: String(operation.weddingId), id: operation.recordId }, body: payload ?? {} }).body;
                            const { familySide, guestType, relationship, ...identity } = data;
                            existing.set(identity);
                            existing.increment();
                            await existing.save({ session });
                            if (familySide)
                                participation.familySide = familySide;
                            if (guestType)
                                participation.guestType = guestType;
                            if (relationship !== undefined)
                                participation.relationship = relationship;
                            participation.increment();
                            await participation.save({ session });
                        }
                        await writeAudit({ userId: user.id, weddingId: String(operation.weddingId), action: 'sync_conflict_resolved_client', module: 'guests', recordId: operation.recordId, newData: { guest: existing.toObject(), participation: participation.toObject() }, session });
                    }
                }
                else {
                    await writeAudit({ userId: user.id, weddingId: String(operation.weddingId), action: 'sync_conflict_kept_server', module: operation.module, recordId: operation.recordId, session });
                }
                operation.resolvedAt = now;
                await operation.save({ session });
                resolvedAt = now;
            });
        }
        finally {
            await session.endSession();
        }
        return { operationId, resolution, resolvedAt };
    },
};
//# sourceMappingURL=sync.service.js.map