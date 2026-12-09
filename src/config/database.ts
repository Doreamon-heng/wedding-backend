
import { Pool } from 'pg';
import { env } from './env.js';
import { logger } from './logger.js';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (error) => {
  logger.error({ err: error }, 'Unexpected PostgreSQL pool error');
});

export async function connectDatabase(): Promise<void> {
  await pool.query('SELECT 1');
  logger.info('PostgreSQL connection established');
}

export async function disconnectDatabase(): Promise<void> {
  await pool.end();
  logger.info('PostgreSQL connection closed');
}

