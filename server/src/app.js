const cors = require('cors');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const helmet = require('helmet');
const mongoose = require('mongoose');
const morgan = require('morgan');
const authRoutes = require('./modules/auth/auth.routes');
const projectRoutes = require('./modules/projects/project.routes');
const errorHandler = require('./middleware/errorHandler');
const AppError = require('./utils/AppError');

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseTrustProxy(value) {
  if (value === undefined || value === '') return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return undefined;
}

function allowedOrigins(env) {
  const configured = (env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (configured.length === 0 && (env.NODE_ENV || 'development') !== 'production') {
    return ['http://localhost:5173'];
  }
  return configured;
}

function createCorsOptions(env) {
  const origins = allowedOrigins(env);
  return {
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new AppError('Origin is not allowed by CORS', 403));
    },
  };
}

function rateLimitHandler(_request, response) {
  response.status(429).json({
    success: false,
    message: 'Too many requests',
  });
}

function createLimiters(env) {
  const production = env.NODE_ENV === 'production';
  const shared = {
    standardHeaders: true,
    legacyHeaders: false,
    handler: rateLimitHandler,
  };
  return {
    globalLimiter: rateLimit({
      ...shared,
      windowMs: positiveInteger(env.GLOBAL_RATE_LIMIT_WINDOW_MS, FIFTEEN_MINUTES_MS),
      limit: positiveInteger(env.GLOBAL_RATE_LIMIT_MAX, production ? 300 : 5000),
    }),
    loginLimiter: rateLimit({
      ...shared,
      windowMs: positiveInteger(env.AUTH_RATE_LIMIT_WINDOW_MS, FIFTEEN_MINUTES_MS),
      limit: positiveInteger(env.AUTH_RATE_LIMIT_MAX, production ? 10 : 1000),
      skipSuccessfulRequests: true,
    }),
    registerLimiter: rateLimit({
      ...shared,
      windowMs: positiveInteger(env.AUTH_RATE_LIMIT_WINDOW_MS, FIFTEEN_MINUTES_MS),
      limit: positiveInteger(env.AUTH_RATE_LIMIT_MAX, production ? 10 : 1000),
    }),
  };
}

function createApp({ env = process.env, dbConnection = mongoose.connection } = {}) {
  const app = express();
  const trustProxy = parseTrustProxy(env.TRUST_PROXY);
  if (trustProxy !== undefined) {
    app.set('trust proxy', trustProxy);
  }

  const { globalLimiter, loginLimiter, registerLimiter } = createLimiters(env);

  app.use(helmet());
  app.use(cors(createCorsOptions(env)));
  app.use(express.json({ limit: '10kb' }));
  app.use(morgan('dev'));

  app.get('/api/v1/health', (_request, response) => {
    const connected = dbConnection.readyState === 1;
    response.status(connected ? 200 : 503).json({
      status: connected ? 'ok' : 'degraded',
      db: connected ? 'up' : 'down',
    });
  });

  app.use(globalLimiter);
  app.use('/api/v1/auth/login', loginLimiter);
  app.use('/api/v1/auth/register', registerLimiter);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/projects', projectRoutes);
  app.use(errorHandler);

  return app;
}

const app = createApp();

module.exports = app;
module.exports.createApp = createApp;
module.exports.createCorsOptions = createCorsOptions;
module.exports.createLimiters = createLimiters;
