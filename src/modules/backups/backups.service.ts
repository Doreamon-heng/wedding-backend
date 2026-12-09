import { AppError } from '../../middlewares/error-handler.js';
import { writeAudit } from '../audit-logs/audit.service.js';
import { BackupRecord } from './backup-record.model.js';
export const backupsService = {
  list: () => BackupRecord.find().sort({ createdAt: -1 }).limit(100),
  async register(data: Record<string, unknown>, userId: string) { const item = await BackupRecord.create({ ...data, initiatedBy: userId }); await writeAudit({ userId, action: 'backup_registered', module: 'backups', recordId: item.id, newData: item.toObject() }); return item; },
  async verify(id: string, data: { verified: boolean; checksum?: string; details?: string }, userId: string) {
    const item = await BackupRecord.findByIdAndUpdate(id, { $set: { verification: data.verified ? 'verified' : 'failed', verifiedAt: new Date(), ...(data.checksum ? { checksum: data.checksum } : {}), metadata: { verificationDetails: data.details ?? null } }, $inc: { version: 1 } }, { new: true, runValidators: true });
    if (!item) throw new AppError(404, 'Backup record not found');
    await writeAudit({ userId, action: 'backup_verified', module: 'backups', recordId: item.id, newData: { verification: item.verification, verifiedAt: item.verifiedAt } }); return item;
  },
  async requestRestore(id: string, userId: string) {
    const item = await BackupRecord.findOneAndUpdate({ _id: id, status: 'completed', verification: 'verified' }, { $set: { status: 'restore_requested', restoreRequestedAt: new Date(), restoreRequestedBy: userId }, $inc: { version: 1 } }, { new: true });
    if (!item) throw new AppError(409, 'Only a completed and verified backup can be queued for restoration');
    await writeAudit({ userId, action: 'restore_requested', module: 'backups', recordId: item.id, newData: { status: item.status } }); return item;
  },
};
