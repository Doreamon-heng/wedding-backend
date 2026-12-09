import mongoose from 'mongoose';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
export const connectDatabase = async () => {
    try {
        await mongoose.connect(env.MONGODB_URI);
        logger.info('MongoDB connected successfully');
    }
    catch (error) {
        logger.error({ err: error }, 'MongoDB connection failed');
        throw error;
    }
};
export const disconnectDatabase = async () => {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
};
//# sourceMappingURL=server.js.map