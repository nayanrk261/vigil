require('dotenv').config();

const mongoose = require('mongoose');
const app = require('./src/app');
const connectToMongoDB = require('./src/db/connection');
const scheduler = require('./src/scheduler');
const alertDispatcher = require('./src/modules/alerts/alert.dispatcher');

const port = Number(process.env.PORT) || 3000;
let server;
let shuttingDown = false;

async function startServer() {
  try {
    await connectToMongoDB();
    if (shuttingDown) return;

    server = app.listen(port, () => {
      console.log(`Server listening on port ${port}`);
      scheduler.start();
      if (process.env.NODE_ENV !== 'test') {
        alertDispatcher.start();
      }
    });
  } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`);
    process.exitCode = 1;
  }
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  scheduler.stop();
  alertDispatcher.stop();

  const finishShutdown = () => {
    mongoose.disconnect().finally(() => process.exit(0));
  };

  if (server) {
    server.close(finishShutdown);
  } else {
    finishShutdown();
  }
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

startServer();