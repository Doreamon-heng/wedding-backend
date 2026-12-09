import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';

export async function connectDatabase(): Promise<void> {
  mongoose.set('sanitizeFilter', true);
  await mongoose.connect(env.DATABASE_URL, {
    serverSelectionTimeoutMS: 10_000,
    autoIndex: env.NODE_ENV !== 'production',
  });
  logger.info('MongoDB connection established');
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
