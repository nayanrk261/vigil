require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const connectToMongoDB = require('../src/db/connection');
const User = require('../src/modules/auth/user.model');
const Project = require('../src/modules/projects/project.model');
const Service = require('../src/modules/services/service.model');
const Check = require('../src/modules/checks/check.model');
const Incident = require('../src/modules/incidents/incident.model');

async function main() {
  await connectToMongoDB();
  try {
    await Incident.collection.dropIndexes();
  } catch (error) {
    if (error.codeName !== 'IndexNotFound') throw error;
  }
  await Incident.collection.createIndex(
    { service: 1 },
    {
      unique: true,
      partialFilterExpression: { isActive: true },
      name: 'service_active_unique',
    }
  );

  const user = await User.findOne().sort({ createdAt: 1 });
  if (!user) throw new Error('Create a user before running the dashboard seed');

  const existingProject = await Project.findOne({ name: 'Vigil Dashboard Seed' });
  if (existingProject) {
    const existingServices = await Service.find({ project: existingProject._id }, '_id');
    const existingServiceIds = existingServices.map((service) => service._id);
    await Check.deleteMany({ service: { $in: existingServiceIds } });
    await Incident.deleteMany({ project: existingProject._id });
    await Service.deleteMany({ project: existingProject._id });
    await Project.deleteOne({ _id: existingProject._id });
  }

  const project = await Project.create({
    name: 'Vigil Dashboard Seed',
    createdBy: user._id,
    members: [{ user: user._id, role: 'admin' }],
  });

  const services = await Service.insertMany(
    Array.from({ length: 10 }, (_, index) => ({
      project: project._id,
      name: `Seed Service ${index + 1}`,
      url: `https://example.com/seed/${index + 1}`,
      method: 'GET',
      expectedStatus: 200,
      intervalSec: 60,
      timeoutMs: 5000,
      failThreshold: 3,
      active: false,
      state: index < 8 ? 'up' : 'down',
    }))
  );

  const now = Date.now();
  const minuteCount = 7 * 24 * 60;
  const documents = [];
  for (const service of services) {
    for (let index = 0; index < minuteCount; index += 1) {
      const outage = index > minuteCount - 180 && index < minuteCount - 120 && Number(service.name.slice(-1)) % 3 === 0;
      documents.push({
        service: service._id,
        status: outage ? 'down' : 'up',
        statusCode: outage ? 500 : 200,
        responseMs: outage ? 900 : 40 + ((index + Number(service.name.slice(-1))) % 120),
        error: outage ? 'Unexpected status code: 500' : null,
        checkedAt: new Date(now - (minuteCount - index) * 60 * 1000),
      });
    }
  }

  for (let start = 0; start < documents.length; start += 5000) {
    await Check.insertMany(documents.slice(start, start + 5000), { ordered: false });
  }

  const nowDate = new Date();
  await Incident.create({
    project: project._id,
    service: services[8]._id,
    title: 'Seed active incident',
    status: 'open',
    severity: 'major',
    openedAt: new Date(nowDate.getTime() - 2 * 60 * 60 * 1000),
    lastFailureAt: nowDate,
    failureCount: 3,
    isActive: true,
  });
  await Incident.create({
    project: project._id,
    service: services[9]._id,
    title: 'Seed acknowledged incident',
    status: 'acknowledged',
    severity: 'minor',
    openedAt: new Date(nowDate.getTime() - 90 * 60 * 1000),
    acknowledgedAt: new Date(nowDate.getTime() - 60 * 60 * 1000),
    isActive: true,
  });
  await Incident.create({
    project: project._id,
    service: services[0]._id,
    title: 'Seed resolved incident',
    status: 'resolved',
    severity: 'major',
    openedAt: new Date(nowDate.getTime() - 26 * 60 * 60 * 1000),
    resolvedAt: new Date(nowDate.getTime() - 24 * 60 * 60 * 1000),
    isActive: false,
  });

  await Service.updateOne(
    { _id: services[8]._id },
    { $set: { lastCheckedAt: nowDate } }
  );

  console.log(JSON.stringify({ projectId: project._id, services: services.length, checks: documents.length }));
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error.message);
  await mongoose.disconnect();
  process.exitCode = 1;
});
