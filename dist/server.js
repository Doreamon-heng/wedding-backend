import { app } from './app.js';
import { connectDatabase, disconnectDatabase, } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
let shuttingDown = false;
async function shutdown(signal) {
    if (shuttingDown)
        return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down');
    server.close(async (error) => {
        if (error) {
            logger.error({ err: error }, 'HTTP server close failed');
        }
        try {
            await disconnectDatabase();
            process.exit(error ? 1 : 0);
        }
        catch (disconnectError) {
            logger.error({ err: disconnectError }, 'Database shutdown failed');
            process.exit(1);
        }
    });
}
await connectDatabase();
const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, 'API listening');
});
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
//# sourceMappingURL=server.js.map