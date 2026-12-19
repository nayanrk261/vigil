const { z } = require('zod');

const optionalBoolean = z.preprocess((value) => {
  if (value === undefined || value === '') return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
}, z.boolean().optional());

const optionalPort = z.coerce.number().int().min(1).max(65535).optional();
const optionalPositiveInteger = z.coerce.number().int().positive().optional();

const trustProxySchema = z.preprocess((value) => {
  if (value === undefined || value === '') return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return value;
}, z.union([z.boolean(), z.number().int().min(0)]).optional());

const envSchema = z
  .object({
    MONGO_URI: z.string().trim().min(1),
    JWT_SECRET: z.string().min(32),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    CORS_ORIGIN: z.string().trim().optional(),
    TRUST_PROXY: trustProxySchema,
    GLOBAL_RATE_LIMIT_WINDOW_MS: optionalPositiveInteger,
    GLOBAL_RATE_LIMIT_MAX: optionalPositiveInteger,
    AUTH_RATE_LIMIT_WINDOW_MS: optionalPositiveInteger,
    AUTH_RATE_LIMIT_MAX: optionalPositiveInteger,
    SMTP_HOST: z.string().trim().min(1).optional(),
    SMTP_PORT: optionalPort,
    SMTP_SECURE: optionalBoolean,
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASS: z.string().min(1).optional(),
    SMTP_FROM: z.string().trim().min(1).optional(),
    MAILTRAP_HOST: z.string().trim().min(1).optional(),
    MAILTRAP_PORT: optionalPort,
    MAILTRAP_SECURE: optionalBoolean,
    MAILTRAP_USER: z.string().min(1).optional(),
    MAILTRAP_PASS: z.string().min(1).optional(),
  })
  .passthrough()
  .superRefine((env, context) => {
    const origins = (env.CORS_ORIGIN || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);

    if (env.NODE_ENV === 'production' && origins.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['CORS_ORIGIN'],
        message: 'CORS_ORIGIN is required in production',
      });
    }

    if (origins.some((origin) => {
      try {
        return new URL(origin).origin !== origin;
      } catch {
        return true;
      }
    })) {
      context.addIssue({
        code: 'custom',
        path: ['CORS_ORIGIN'],
        message: 'CORS_ORIGIN must contain comma-separated origins',
      });
    }
  });

class EnvironmentValidationError extends Error {
  constructor(variables) {
    super(`Invalid environment variables: ${variables.join(', ')}`);
    this.name = 'EnvironmentValidationError';
    this.variables = variables;
  }
}

function validateEnv(input) {
  const result = envSchema.safeParse(input);
  if (!result.success) {
    const variables = [...new Set(result.error.issues.map((issue) => issue.path[0]).filter(Boolean))];
    throw new EnvironmentValidationError(variables);
  }

  const env = result.data;
  const production = env.NODE_ENV === 'production';
  return {
    ...env,
    CORS_ORIGINS: (env.CORS_ORIGIN || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    GLOBAL_RATE_LIMIT_WINDOW_MS: env.GLOBAL_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000,
    GLOBAL_RATE_LIMIT_MAX: env.GLOBAL_RATE_LIMIT_MAX || (production ? 300 : 5000),
    AUTH_RATE_LIMIT_WINDOW_MS: env.AUTH_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000,
    AUTH_RATE_LIMIT_MAX: env.AUTH_RATE_LIMIT_MAX || (production ? 10 : 1000),
  };
}

function applyValidatedEnv(env, target = process.env) {
  for (const [key, value] of Object.entries(env)) {
    if (key === 'CORS_ORIGINS' || value === undefined) continue;
    target[key] = String(value);
  }
}

module.exports = {
  EnvironmentValidationError,
  applyValidatedEnv,
  validateEnv,
};
