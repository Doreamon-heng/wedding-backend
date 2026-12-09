import { Schema, model } from 'mongoose';
const auditLogSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    weddingId: { type: Schema.Types.ObjectId, ref: 'Wedding', default: null, index: true },
    action: { type: String, required: true, maxlength: 80 },
    module: { type: String, required: true, maxlength: 80 },
    recordId: { type: String, default: null, maxlength: 100 },
    previousData: { type: Schema.Types.Mixed, default: null },
    newData: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, default: null },
    deviceInfo: { type: String, default: null },
}, { timestamps: { createdAt: true, updatedAt: false }, versionKey: false, strict: 'throw' });
auditLogSchema.index({ weddingId: 1, createdAt: -1 });
export const AuditLog = model('AuditLog', auditLogSchema);
//# sourceMappingURL=audit-log.model.js.map