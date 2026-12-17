const dashboardService = require('./dashboard.service');
const { validateDashboardQuery } = require('./dashboard.validation');

async function getSummary(request, response) {
  const { range } = validateDashboardQuery(request.query);
  const summary = await dashboardService.getSummary(request.project._id, range);
  response.status(200).json(summary);
}

async function getServiceStats(request, response) {
  const { range } = validateDashboardQuery(request.query);
  const stats = await dashboardService.getServiceStats(
    request.project._id,
    request.params.serviceId,
    range
  );
  response.status(200).json(stats);
}

module.exports = {
  getSummary,
  getServiceStats,
};
