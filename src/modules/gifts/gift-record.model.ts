import { Schema, model } from 'mongoose';

const giftRecordSchema = new Schema(
  {
    recordId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      match:
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    },
    weddingId: { type: Schema.Types.ObjectId, ref: 'Wedding', required: true },
    guestId: { type: Schema.Types.ObjectId, ref: 'Guest', required: true },
    participationId: {
      type: Schema.Types.ObjectId,
      ref: 'WeddingParticipation',
      required: true,
    },
    envelopeNumber: { type: String, trim: true, maxlength: 80, default: null },
    familySide: { type: String, enum: ['bride', 'groom'], required: true },
    giftType: { type: String, enum: ['cash', 'physical'], required: true },
    amount: { type: Schema.Types.Decimal128, default: null },
    currency: { type: String, enum: ['USD', 'KHR'], default: null },
    address: { type: String, trim: true, maxlength: 255, default: null },
    description: { type: String, trim: true, maxlength: 2000, default: null },
    receivedAt: { type: Date, required: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    notes: { type: String, trim: true, maxlength: 2000, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: 'version' },
);
giftRecordSchema.index(
  { weddingId: 1, envelopeNumber: 1 },
  {
    unique: true,
    partialFilterExpression: {
      envelopeNumber: { $type: 'string' },
      deletedAt: null,
    },
  },
);
giftRecordSchema.index({ weddingId: 1, receivedAt: -1 });
giftRecordSchema.index({
  weddingId: 1,
  familySide: 1,
  giftType: 1,
  currency: 1,
});
giftRecordSchema.index({ weddingId: 1, guestId: 1 });
giftRecordSchema.pre('validate', function () {
  if (this.giftType === 'cash') {
    if (!this.amount || !this.currency || Number(this.amount.toString()) <= 0)
      this.invalidate(
        'amount',
        'Cash gifts require a positive amount and currency',
      );
    if (this.amount && !/^\d{1,12}(?:\.\d{1,2})?$/.test(this.amount.toString()))
      this.invalidate(
        'amount',
        'Cash amount supports at most two decimal places',
      );
  }
  if (this.giftType === 'physical') {
    if (!this.description?.trim())
      this.invalidate('description', 'Physical gifts require a description');
    if (this.amount || this.currency)
      this.invalidate(
        'amount',
        'Physical gifts cannot have a cash amount or currency',
      );
  }
});
export const GiftRecord = model('GiftRecord', giftRecordSchema);
