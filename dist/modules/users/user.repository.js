import { User } from './user.model.js';
import mongoose from 'mongoose';
export const userRepository = {
    findByEmail: (email) => User.findOne({ email: email.toLowerCase() }).select('+passwordHash'),
    findById: (id) => User.findById(id),
    async create(data, session) {
        const document = {
            ...data,
            weddingIds: data.weddingIds.map((id) => new mongoose.Types.ObjectId(id)),
        };
        if (session) {
            const [user] = await User.create([document], { session });
            return user;
        }
        return User.create(document);
    },
};
//# sourceMappingURL=user.repository.js.map