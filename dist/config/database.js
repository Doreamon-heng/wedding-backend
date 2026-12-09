import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';
export async function connectDatabase() {
    mongoose.set('sanitizeFilter', true);
    await mongoose.connect(env.MONGODB_URI, {
        serverSelectionTimeoutMS: 10_000,
        autoIndex: env.NODE_ENV !== 'production',
    });
    logger.info('MongoDB connection established');
}
export async function disconnectDatabase() {
    await mongoose.disconnect();
}
//# sourceMappingURL=database.js.map