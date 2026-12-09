import { Schema, model } from 'mongoose';
const multilingual = {
    kh: { type: String, trim: true, maxlength: 160 },
    en: { type: String, trim: true, maxlength: 160 },
    zh: { type: String, trim: true, maxlength: 160 },
};
const ownerSchema = new Schema({
    khmerName: { type: String, trim: true, maxlength: 160 },
    englishName: { type: String, trim: true, maxlength: 160 },
    chineseName: { type: String, trim: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 40 },
    address: { type: String, trim: true, maxlength: 500 },
    photo: { type: String, trim: true, maxlength: 1000 },
}, { _id: false });
const weddingSchema = new Schema({
    title: { type: String, trim: true, maxlength: 240 },
    groom: { type: ownerSchema, default: () => ({}) },
    bride: { type: ownerSchema, default: () => ({}) },
    groomNameKh: { type: String, trim: true, maxlength: 160 },
    groomNameEn: { type: String, trim: true, maxlength: 160 },
    groomNameZh: { type: String, trim: true, maxlength: 160 },
    brideNameKh: { type: String, trim: true, maxlength: 160 },
    brideNameEn: { type: String, trim: true, maxlength: 160 },
    brideNameZh: { type: String, trim: true, maxlength: 160 },
    phone: { type: String, trim: true, maxlength: 40 },
    weddingDate: { type: Date, required: true, index: true },
    weddingTime: { type: String, trim: true, maxlength: 20 },
    venue: { type: String, trim: true, maxlength: 240 },
    address: { type: String, trim: true, maxlength: 500 },
    description: { type: String, trim: true, maxlength: 4000 },
    image: { type: String, maxlength: 1000 },
    status: {
        type: String,
        enum: ['upcoming', 'active', 'completed', 'cancelled'],
        default: 'upcoming',
        index: true,
    },
    ownersArchivedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    archivedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: 'version' });
weddingSchema.index({ status: 1, weddingDate: 1 });
export const Wedding = model('Wedding', weddingSchema);
//# sourceMappingURL=wedding.model.js.map