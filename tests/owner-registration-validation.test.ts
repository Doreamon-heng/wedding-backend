import { registerWeddingOwnerSchema } from '../src/modules/auth/auth.validation.js';

describe('Wedding Owner self-registration', () => {
  it('accepts a simple phone, email, and password signup without wedding details', () => {
    const result = registerWeddingOwnerSchema.safeParse({
      body: {
        phone: '+855 12 345 678',
        email: 'owner@example.com',
        password: 'a-long-owner-password',
      },
    });

    expect(result.success).toBe(true);
  });

  it('requires a valid email, phone number, and 12-character password', () => {
    const result = registerWeddingOwnerSchema.safeParse({
      body: { phone: '123', email: 'not-an-email', password: 'short' },
    });

    expect(result.success).toBe(false);
  });
});
