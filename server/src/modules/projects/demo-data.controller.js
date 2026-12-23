const demoDataService = require('./demo-data.service');

async function createDemoData(request, response) {
  const result = await demoDataService.createDemoData(request.project._id, request.user._id);
  response.status(201).json({ success: true, ...result });
}

async function deleteDemoData(request, response) {
  const result = await demoDataService.deleteDemoData(request.project._id);
  response.status(200).json({ success: true, ...result });
}

module.exports = { createDemoData, deleteDemoData };
