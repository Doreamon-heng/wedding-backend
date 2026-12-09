import { Schema, model } from 'mongoose';
const syncOperationSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true }, idempotencyKey: { type: String, required: true, maxlength: 128 },
    operationId: { type: String, required: true, maxlength: 100 }, module: { type: String, enum: ['gifts', 'guests', 'weddings'], required: true }, action: { type: String, enum: ['create', 'update', 'delete'], required: true },
    weddingId: { type: Schema.Types.ObjectId, ref: 'Wedding', required: true }, recordId: { type: String, required: true }, status: { type: String, enum: ['accepted', 'conflict', 'rejected'], required: true }, serverVersion: { type: Number, default: null },
    result: { type: Schema.Types.Mixed, default: null }, error: { type: String, default: null }, resolvedAt: { type: Date, default: null },
    retryable: { type: Boolean, default: false },
}, { timestamps: true, versionKey: false });
syncOperationSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
syncOperationSchema.index({ operationId: 1, userId: 1 }, { unique: true });
syncOperationSchema.index({ updatedAt: 1 });
export const SyncOperation = model('SyncOperation', syncOperationSchema);
//# sourceMappingURL=sync-operation.model.js.map