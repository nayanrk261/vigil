const serviceService = require('./service.service');

async function createService(request, response) {
  const service = await serviceService.createService(request.project, request.body);
  response.status(201).json({ success: true, service });
}

async function listServices(request, response) {
  const services = await serviceService.listServices(request.project._id);
  response.status(200).json({ success: true, services });
}

async function getService(request, response) {
  const service = await serviceService.getService(request.project._id, request.params.serviceId);
  response.status(200).json({ success: true, service });
}

async function updateService(request, response) {
  const service = await serviceService.updateService(
    request.project._id,
    request.params.serviceId,
    request.body
  );
  response.status(200).json({ success: true, service });
}

module.exports = {
  createService,
  getService,
  listServices,
  updateService,
};
