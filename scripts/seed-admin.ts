
import 'dotenv/config';
import { Pool } from 'pg';
import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';

const databaseUrl = process.env.DATABASE_URL;
const name = process.env.SEED_ADMIN_NAME;
const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;

if (!databaseUrl || !name || !email || !password || password.length < 12) {
  throw new Error(
    'Set DATABASE_URL, SEED_ADMIN_NAME, SEED_ADMIN_EMAIL and a password of at least 12 characters.'
  );
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
});

try {
  const existing = await pool.query(
    'SELECT id FROM users WHERE email = $1',
    [email]
  );

  if (existing.rows.length > 0) {
    throw new Error('An account with this email already exists.');
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
  });

  const admin = {
    name,
    email,
    passwordHash,
    role: 'admin',
    accountType: 'admin',
    active: true,
    weddingIds: [],
    permissions: [],
    tokenVersion: 0,
  };

  await pool.query(
    `INSERT INTO users (id, data, version, email)
     VALUES ($1, $2::jsonb, 0, $3)`,
    [randomUUID(), JSON.stringify(admin), email]
  );

  console.info(`Admin account created for ${email}`);
} finally {
  await pool.end();
}
