import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';
export const connectDatabase = async () => {
    try {
        await mongoose.connect(env.MONGODB_URI);
        logger.info('MongoDB connected successfully');
    }
    catch (error) {
        logger.error({ err: error }, 'Database connection failed');
        throw error;
    }
};
export const disconnectDatabase = async () => {
    try {
        await mongoose.disconnect();
        logger.info('Database disconnected successfully');
    }
    catch (error) {
        logger.error({ err: error }, 'Database disconnection failed');
        throw error;
    }
};
//# sourceMappingURL=database.js.map