const { EnvironmentValidationError, validateEnv } = require('../src/config/env');

const valid = {
  MONGO_URI: 'mongodb://example.invalid/vigil_test',
  JWT_SECRET: 'a'.repeat(32),
  NODE_ENV: 'test',
};

function expectInvalid(input, variable) {
  try {
    validateEnv(input);
    throw new Error('Expected environment validation to fail');
  } catch (error) {
    expect(error).toBeInstanceOf(EnvironmentValidationError);
    expect(error.variables).toContain(variable);
    expect(error.message).not.toContain(String(input[variable]));
  }
}

describe('startup environment validation', () => {
  it('rejects a missing JWT_SECRET without exposing values', () => {
    const { JWT_SECRET: _secret, ...input } = valid;
    expectInvalid(input, 'JWT_SECRET');
  });

  it('rejects a short JWT_SECRET without exposing its value', () => {
    expectInvalid({ ...valid, JWT_SECRET: 'too-short' }, 'JWT_SECRET');
  });

  it('requires CORS_ORIGIN in production', () => {
    expectInvalid({ ...valid, NODE_ENV: 'production' }, 'CORS_ORIGIN');
  });

  it('applies test-safe defaults', () => {
    const env = validateEnv(valid);
    expect(env).toMatchObject({
      PORT: 3000,
      NODE_ENV: 'test',
      GLOBAL_RATE_LIMIT_MAX: 5000,
      AUTH_RATE_LIMIT_MAX: 1000,
    });
  });
});
