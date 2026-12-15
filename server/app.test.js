const request = require('supertest');
const app = require('./src/app');

describe('GET /api/v1/health', () => {
  it('returns HTTP 200 with an ok status', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});