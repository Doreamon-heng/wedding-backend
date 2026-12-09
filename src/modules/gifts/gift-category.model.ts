import { Schema, model } from 'mongoose';
const categorySchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, ref: 'Wedding', default: null },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    giftType: { type: String, enum: ['cash', 'physical'], required: true },
    active: { type: Boolean, default: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    address: {
      type: String,
      trim: true,
      maxlength: 255,
      default: '',
    },
  },
  { timestamps: true, versionKey: 'version' },
);
categorySchema.index({ weddingId: 1, name: 1 }, { unique: true });
export const GiftCategory = model('GiftCategory', categorySchema);
