import { Schema, model } from 'mongoose';

const guestSchema = new Schema(
  {
    khmerName: { type: String, trim: true, maxlength: 160 },
    englishName: { type: String, trim: true, maxlength: 160 },
    chineseName: { type: String, trim: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 40 },
    gender: {
      type: String,
      enum: ['female', 'male', 'other', 'unspecified'],
      default: 'unspecified',
    },
    address: { type: String, trim: true, maxlength: 500 },
    notes: { type: String, trim: true, maxlength: 2000 },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: 'version' },
);
guestSchema.index({ phone: 1 });
export const Guest = model('Guest', guestSchema);
