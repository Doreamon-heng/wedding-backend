import { User } from './user.model.js';
import mongoose, { type ClientSession } from 'mongoose';
import type { Role } from '../../constants/permissions.js';

type NewUser = {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  weddingIds: string[];
};

export const userRepository = {
  findByEmail: (email: string) =>
    User.findOne({ email: email.toLowerCase() }).select('+passwordHash'),
  findById: (id: string) => User.findById(id),
  async create(data: NewUser, session?: ClientSession) {
    const document = {
      ...data,
      weddingIds: data.weddingIds.map((id) => new mongoose.Types.ObjectId(id)),
    };
    if (session) {
      const [user] = await User.create([document], { session });
      return user!;
    }
    return User.create(document);
  },
};
