const request = require('supertest');
const app = require('../src/app');
const { createApp } = require('../src/app');

describe('GET /api/v1/health', () => {
  it('returns HTTP 200 with an ok status when MongoDB is connected', async () => {
    const connectedApp = createApp({
      env: { NODE_ENV: 'test' },
      dbConnection: { readyState: 1 },
    });
    const response = await request(connectedApp).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', db: 'up' });
  });
});

describe('auth endpoints', () => {
  it('rejects invalid registration data', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'not-an-email', password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.details).toEqual(expect.any(Array));
  });

  it('requires a bearer token for the current-user endpoint', async () => {
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Authentication required');
  });

  it('requires authentication for project routes', async () => {
    const response = await request(app).get('/api/v1/projects');

    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Authentication required');
  });
});
