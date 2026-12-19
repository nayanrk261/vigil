require('dotenv').config({ quiet: true });

const { applyValidatedEnv, validateEnv } = require('./src/config/env');

let env;
try {
  env = validateEnv(process.env);
  applyValidatedEnv(env);
} catch (error) {
  const variables = error.variables?.length ? error.variables.join(', ') : 'unknown';
  console.error(`Invalid environment variables: ${variables}`);
  process.exit(1);
}

const mongoose = require('mongoose');
const app = require('./src/app');
const connectToMongoDB = require('./src/db/connection');
const scheduler = require('./src/scheduler');
const alertDispatcher = require('./src/modules/alerts/alert.dispatcher');

let server;
let shutdownPromise;
let requestedExitCode = 0;

async function startServer() {
  try {
    await connectToMongoDB();
    if (shutdownPromise) return;

    server = app.listen(env.PORT, () => {
      console.log(`Server listening on port ${env.PORT}`);
      scheduler.start();
      if (env.NODE_ENV !== 'test') {
        alertDispatcher.start();
      }
    });
  } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`);
    await shutdown(1, 'startup failure');
  }
}

function closeHttpServer() {
  if (!server) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function shutdown(exitCode = 0, reason = 'shutdown') {
  requestedExitCode = Math.max(requestedExitCode, exitCode);
  if (shutdownPromise) return shutdownPromise;

  console.log(`Starting graceful shutdown (${reason})`);
  scheduler.stop();
  alertDispatcher.stop();

  shutdownPromise = (async () => {
    const forceExit = setTimeout(() => {
      console.error('Graceful shutdown timed out');
      process.exit(1);
    }, 10_000);

    try {
      await closeHttpServer();
      await mongoose.disconnect();
      clearTimeout(forceExit);
      process.exit(requestedExitCode);
    } catch (error) {
      clearTimeout(forceExit);
      console.error(`Graceful shutdown failed: ${error.message}`);
      process.exit(1);
    }
  })();

  return shutdownPromise;
}

process.on('SIGINT', () => {
  void shutdown(0, 'SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown(0, 'SIGTERM');
});
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled rejection', reason);
  void shutdown(1, 'unhandledRejection');
});
process.on('uncaughtException', (error) => {
  console.error('Uncaught exception', error);
  void shutdown(1, 'uncaughtException');
});

void startServer();
