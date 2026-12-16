const checkService = require('./check.service');

async function listChecks(request, response) {
  const checks = await checkService.listChecks(
    request.project._id,
    request.params.serviceId,
    request.query
  );
  response.status(200).json({ success: true, checks });
}

module.exports = {
  listChecks,
};
