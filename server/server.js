require('dotenv').config();

const mongoose = require('mongoose');
const app = require('./src/app');
const connectToMongoDB = require('./src/db/connection');

const port = Number(process.env.PORT) || 3000;

const server = app.listen(port, () => {
  console.log(`Server listening on port ${port}`);

  connectToMongoDB().catch((error) => {
    console.error(`MongoDB connection failed: ${error.message}`);
  });
});

function shutdown() {
  server.close(() => {
    mongoose.disconnect().finally(() => process.exit(0));
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);