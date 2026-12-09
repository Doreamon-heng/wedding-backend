import 'dotenv/config';
import mongoose from 'mongoose';
import argon2 from 'argon2';
import { User } from '../src/modules/users/user.model.js';

const uri = process.env.MONGODB_URI;
const name = process.env.SEED_ADMIN_NAME;
const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;
if (!uri || !name || !email || !password || password.length < 12) throw new Error('Set MONGODB_URI, SEED_ADMIN_NAME, SEED_ADMIN_EMAIL and a SEED_ADMIN_PASSWORD of at least 12 characters.');
await mongoose.connect(uri, { autoIndex: false });
try {
  if (await User.exists({ email })) throw new Error('An account with this email already exists; refusing to reset it.');
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  await User.create({ name, email, passwordHash, role: 'admin', active: true, weddingIds: [] });
  console.info(`Admin account created for ${email}`);
} finally { await mongoose.disconnect(); }
