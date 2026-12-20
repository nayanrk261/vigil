process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration-test-jwt-secret-at-least-32-characters';
process.env.JWT_EXPIRES_IN = '1h';
process.env.GLOBAL_RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.CORS_ORIGIN = 'http://localhost:5173';

const mongoose = require('mongoose');
const os = require('os');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../../../src/app');

let mongod;
const app = createApp({ env: process.env, dbConnection: mongoose.connection });

jest.setTimeout(180000);

beforeAll(async () => {
  mongod = await MongoMemoryServer.create({
    binary: { version: '7.0.14' },
    instance: { dbName: 'vigil_integration' },
  });
  await mongoose.connect(mongod.getUri(), { runtimeAdapters: { os } });
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
});

beforeEach(async () => {
  await Promise.all(
    Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})),
  );
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

module.exports = { app, mongoose };
