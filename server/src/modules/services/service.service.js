const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const Service = require('./service.model');

const editableFields = [
  'name',
  'url',
  'method',
  'expectedStatus',
  'intervalSec',
  'timeoutMs',
  'failThreshold',
  'active',
];

async function createService(project, data) {
  const serviceCount = await Service.countDocuments({ project: project._id });
  if (serviceCount >= 20) {
    throw new AppError('A project cannot have more than 20 services', 409);
  }

  const serviceData = { project: project._id };
  for (const field of editableFields) {
    if (data[field] !== undefined) {
      serviceData[field] = data[field];
    }
  }

  return Service.create(serviceData);
}

function listServices(projectId) {
  return Service.find({ project: projectId }).sort({ createdAt: -1 });
}

async function getService(projectId, serviceId) {
  if (!mongoose.isValidObjectId(serviceId)) {
    throw new AppError('Service not found', 404);
  }

  const service = await Service.findOne({ _id: serviceId, project: projectId });
  if (!service) {
    throw new AppError('Service not found', 404);
  }

  return service;
}

async function updateService(projectId, serviceId, data) {
  if (!mongoose.isValidObjectId(serviceId)) {
    throw new AppError('Service not found', 404);
  }

  const service = await Service.findOne({ _id: serviceId, project: projectId });
  if (!service) {
    throw new AppError('Service not found', 404);
  }

  const targetChanged = ['url', 'method', 'expectedStatus'].some(
    (field) => data[field] !== undefined && data[field] !== service[field]
  );
  const resumed = data.active === true && service.active === false;

  for (const field of editableFields) {
    if (data[field] !== undefined) {
      service[field] = data[field];
    }
  }

  if (targetChanged || resumed) {
    service.state = 'unknown';
    service.consecutiveFailures = 0;
    service.consecutiveSuccesses = 0;
  }

  await service.save();
  return service;
}

module.exports = {
  createService,
  getService,
  listServices,
  updateService,
};
