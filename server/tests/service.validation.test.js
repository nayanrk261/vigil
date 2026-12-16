const {
  createServiceSchema,
  isSafeHttpUrl,
  updateServiceSchema,
} = require('../src/modules/services/service.validation');

describe('service validation', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('fills defaults and strips system-managed fields', () => {
    process.env.NODE_ENV = 'test';

    expect(
      createServiceSchema.parse({
        name: '  API  ',
        url: 'https://example.com/health',
        state: 'down',
        consecutiveFailures: 8,
        lastCheckedAt: '2026-01-01T00:00:00.000Z',
      })
    ).toEqual({
      name: 'API',
      url: 'https://example.com/health',
      method: 'GET',
      expectedStatus: 200,
      intervalSec: 60,
      timeoutMs: 5000,
      failThreshold: 3,
      active: true,
    });
  });

  it('accepts partial updates while stripping state changes', () => {
    expect(updateServiceSchema.parse({ active: false, state: 'down' })).toEqual({
      active: false,
    });
    expect(updateServiceSchema.safeParse({}).success).toBe(false);
  });

  it.each([
    ['ftp://example.com', { name: 'API' }],
    ['abc', { name: 'API' }],
    ['https://example.com', { name: 'API', intervalSec: 5 }],
    ['https://example.com', { name: 'API', intervalSec: '60' }],
    ['https://example.com', { name: 'API', timeoutMs: 30001 }],
    ['https://example.com', { name: 'API', failThreshold: 11 }],
    ['https://example.com', { name: 'API', expectedStatus: 99 }],
    ['https://example.com', { name: 'API', expectedStatus: '200' }],
    ['https://example.com', { name: 'n'.repeat(81) }],
    ['https://example.com', { name: 'API', intervalSec: 86401 }],
  ])('rejects invalid URL or config %j', (url, extra) => {
    process.env.NODE_ENV = 'test';
    expect(createServiceSchema.safeParse({ ...extra, url }).success).toBe(false);
  });

  it('blocks local and private targets only in production', () => {
    process.env.NODE_ENV = 'development';
    expect(isSafeHttpUrl('http://localhost:4000')).toBe(true);
    expect(isSafeHttpUrl('http://10.2.3.4')).toBe(true);

    process.env.NODE_ENV = 'production';
    for (const url of [
      'http://localhost:4000',
      'http://127.0.0.1:4000',
      'http://0.0.0.0',
      'http://10.0.0.1',
      'http://172.16.0.1',
      'http://172.31.255.255',
      'http://192.168.1.1',
      'http://169.254.1.1',
      'http://100.64.0.1',
      'http://224.0.0.1',
    ]) {
      expect(createServiceSchema.safeParse({ name: 'API', url }).success).toBe(false);
    }

    expect(createServiceSchema.safeParse({ name: 'API', url: 'http://example.com' }).success).toBe(
      true
    );
  });

  it('rejects URLs containing credentials', () => {
    process.env.NODE_ENV = 'development';
    expect(
      createServiceSchema.safeParse({
        name: 'API',
        url: 'http://user:pass@example.com/health',
      }).success
    ).toBe(false);
  });
});
