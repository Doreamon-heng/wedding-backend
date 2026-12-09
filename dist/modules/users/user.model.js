import { Schema, model } from 'mongoose';
import { roles } from '../../constants/permissions.js';
const userSchema = new Schema({
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        unique: true,
        index: true,
    },
    phone: { type: String, trim: true, maxlength: 40 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: roles, required: true, default: 'staff' },
    accountType: {
        type: String,
        enum: ['system', 'weddingOwner'],
        default: 'system',
        index: true,
    },
    weddingIds: [{ type: Schema.Types.ObjectId, ref: 'Wedding' }],
    active: { type: Boolean, default: true, index: true },
    permissions: [{ type: String }],
    passwordChangedAt: { type: Date, default: Date.now },
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
    passwordResetHash: { type: String, select: false, default: null },
    passwordResetExpiresAt: { type: Date, default: null },
}, { timestamps: true, versionKey: 'version' });
export const User = model('User', userSchema);
//# sourceMappingURL=user.model.js.map