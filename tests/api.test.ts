import request from 'supertest';

describe('API foundation', () => {
  let app: (typeof import('../src/app.js'))['app'];
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/wedding-gift-api-test';
    process.env.JWT_ACCESS_SECRET = 'test-only-secret-that-is-at-least-32-characters';
    const module = await import('../src/app.js');
    app = module.app;
  });

  it('returns the standard envelope for an unknown route', async () => {
    const response = await request(app).get('/api/v1/unknown');
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ success: false, data: null, errors: [] });
  });

  it('reports database readiness without exposing configuration', async () => {
    const response = await request(app).get('/api/v1/health/');
    expect(response.status).toBe(503);
    expect(response.body.data.database).toBe('disconnected');
  });
});
