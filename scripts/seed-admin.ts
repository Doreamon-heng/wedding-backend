
import 'dotenv/config';
import argon2 from 'argon2';

import {
  connectDatabase,
  disconnectDatabase,
} from '../src/config/database.js';

import { User } from '../src/modules/users/user.model.js';
import { permissions } from '../src/constants/permissions.js';

const name = process.env.SEED_ADMIN_NAME?.trim();
const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD;

async function seedAdmin(): Promise<void> {
  if (!name || !email || !password || password.length < 12) {
    throw new Error(
      'Set SEED_ADMIN_NAME, SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (minimum 12 characters).',
    );
  }

  await connectDatabase();

  try {
    // Check whether the admin email already exists
    const existingUser = await User.findOne({ email });

    if (existingUser) {
      throw new Error(
        `An account with email ${email} already exists. No changes were made.`,
      );
    }

    // Hash password using Argon2id
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    // Create system administrator
    const admin = await User.create({
      name,
      email,
      passwordHash,
      role: 'admin',
      accountType: 'system',
      active: true,
      weddingIds: [],
      permissions: [...permissions.admin],
      tokenVersion: 0,
      passwordChangedAt: new Date(),
    });

    console.info('================================');
    console.info('ADMIN ACCOUNT CREATED SUCCESSFULLY');
    console.info('================================');
    console.info(`ID: ${admin.id}`);
    console.info(`Name: ${admin.name}`);
    console.info(`Email: ${admin.email}`);
    console.info(`Role: ${admin.role}`);
    console.info(`Account Type: ${admin.accountType}`);
    console.info(`Active: ${admin.active}`);
    console.info('================================');
  } finally {
    await disconnectDatabase();
  }
}

seedAdmin().catch((error: unknown) => {
  console.error('Admin seed failed:', error);
  process.exitCode = 1;
});
