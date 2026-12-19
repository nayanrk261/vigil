const request = require('supertest');
const express = require('express');
const { createApp, createLimiters } = require('../src/app');

function testApp(env = {}, readyState = 1) {
  return createApp({
    env: {
      NODE_ENV: 'test',
      GLOBAL_RATE_LIMIT_MAX: '5000',
      AUTH_RATE_LIMIT_MAX: '1000',
      ...env,
    },
    dbConnection: { readyState },
  });
}

describe('HTTP hardening', () => {
  it('returns the normal JSON error shape for bodies over 10kb', async () => {
    const response = await request(testApp())
      .post('/api/v1/auth/login')
      .send({ email: 'qa@example.com', password: 'x'.repeat(11_000) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      success: false,
      message: expect.any(String),
    });
  });

  it('returns the normal JSON error shape when the auth limiter is exceeded', async () => {
    const app = testApp({ AUTH_RATE_LIMIT_MAX: '1' });
    const body = { email: 'invalid', password: 'invalid' };

    const first = await request(app).post('/api/v1/auth/login').send(body);
    const second = await request(app).post('/api/v1/auth/login').send(body);

    expect(first.status).toBe(400);
    expect(second.status).toBe(429);
    expect(second.body).toEqual({ success: false, message: 'Too many requests' });
  });

  it('counts only failed logins but counts every registration request', async () => {
    const env = {
      NODE_ENV: 'test',
      AUTH_RATE_LIMIT_MAX: '1',
      AUTH_RATE_LIMIT_WINDOW_MS: '900000',
    };
    const { loginLimiter, registerLimiter } = createLimiters(env);
    const app = express();
    app.use(express.json());
    app.post('/login', loginLimiter, (req, res) => {
      res.status(req.body.success ? 200 : 401).json({ success: req.body.success });
    });
    app.post('/register', registerLimiter, (_req, res) => {
      res.status(201).json({ success: true });
    });

    expect((await request(app).post('/login').send({ success: true })).status).toBe(200);
    expect((await request(app).post('/login').send({ success: true })).status).toBe(200);
    expect((await request(app).post('/login').send({ success: false })).status).toBe(401);
    expect((await request(app).post('/login').send({ success: false })).status).toBe(429);
    expect((await request(app).post('/register').send({})).status).toBe(201);
    expect((await request(app).post('/register').send({})).status).toBe(429);
  });

  it('does not apply global or auth rate limiting to health', async () => {
    const app = testApp({ GLOBAL_RATE_LIMIT_MAX: '1', AUTH_RATE_LIMIT_MAX: '1' });
    const first = await request(app).get('/api/v1/health');
    const second = await request(app).get('/api/v1/health');

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.headers.ratelimit).toBeUndefined();
    expect(second.headers.ratelimit).toBeUndefined();
  });

  it('reports connected and disconnected database health', async () => {
    const connected = await request(testApp({}, 1)).get('/api/v1/health');
    const disconnected = await request(testApp({}, 0)).get('/api/v1/health');

    expect(connected.status).toBe(200);
    expect(connected.body).toEqual({ status: 'ok', db: 'up' });
    expect(disconnected.status).toBe(503);
    expect(disconnected.body).toEqual({ status: 'degraded', db: 'down' });
  });

  it('allows the development Vite origin and requests without Origin', async () => {
    const app = testApp({ NODE_ENV: 'development', CORS_ORIGIN: '' });
    const vite = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');
    const noOrigin = await request(app).get('/api/v1/health');

    expect(vite.status).toBe(200);
    expect(vite.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(noOrigin.status).toBe(200);
  });

  it('allows configured origins and rejects other origins', async () => {
    const app = testApp({
      NODE_ENV: 'production',
      CORS_ORIGIN: 'https://vigil.example,https://admin.vigil.example',
    });
    const allowed = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://vigil.example');
    const denied = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil.example');

    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('https://vigil.example');
    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({
      success: false,
      message: 'Origin is not allowed by CORS',
    });
  });
});
