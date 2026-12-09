import { Schema, model } from 'mongoose';
const participationSchema = new Schema({
    weddingId: { type: Schema.Types.ObjectId, ref: 'Wedding', required: true }, guestId: { type: Schema.Types.ObjectId, ref: 'Guest', required: true },
    relationship: { type: String, trim: true, maxlength: 120 }, familySide: { type: String, enum: ['bride', 'groom'], required: true }, guestType: { type: String, enum: ['individual', 'couple', 'family'], default: 'individual' },
    archivedAt: { type: Date, default: null }, createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, versionKey: 'version' });
participationSchema.index({ weddingId: 1, guestId: 1 }, { unique: true });
participationSchema.index({ weddingId: 1, familySide: 1 });
export const WeddingParticipation = model('WeddingParticipation', participationSchema);
//# sourceMappingURL=wedding-participation.model.js.map