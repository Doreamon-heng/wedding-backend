import { Schema, model } from 'mongoose';
const backupRecordSchema = new Schema({
    provider: { type: String, required: true, maxlength: 80 }, externalId: { type: String, required: true, unique: true },
    status: { type: String, enum: ['queued', 'running', 'completed', 'failed', 'restore_requested', 'restoring', 'restored'], required: true },
    startedAt: { type: Date, default: null }, completedAt: { type: Date, default: null }, verifiedAt: { type: Date, default: null }, verification: { type: String, enum: ['pending', 'verified', 'failed'], default: 'pending' },
    sizeBytes: { type: Number, min: 0, default: null }, checksum: { type: String, default: null }, retentionUntil: { type: Date, default: null },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true }, restoreRequestedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null }, restoreRequestedAt: { type: Date, default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
}, { timestamps: true, versionKey: 'version' });
backupRecordSchema.index({ status: 1, createdAt: -1 });
export const BackupRecord = model('BackupRecord', backupRecordSchema);
//# sourceMappingURL=backup-record.model.js.map