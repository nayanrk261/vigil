const alertService = require('./alert.service');

async function createAlertRule(request, response) {
  const rule = await alertService.createAlertRule(request.project, request.user, request.body);
  response.status(201).json({ rule });
}

async function listAlertRules(request, response) {
  const rules = await alertService.listAlertRules(
    request.project._id,
    request.user._id,
    request.membership.role === 'admin'
  );
  response.status(200).json({ rules });
}

async function updateAlertRule(request, response) {
  const rule = await alertService.updateAlertRule(
    request.project._id,
    request.params.ruleId,
    request.user._id,
    request.membership.role === 'admin',
    request.body
  );
  response.status(200).json({ rule });
}

async function deleteAlertRule(request, response) {
  await alertService.deleteAlertRule(
    request.project._id,
    request.params.ruleId,
    request.user._id,
    request.membership.role === 'admin'
  );
  response.status(204).end();
}

module.exports = {
  createAlertRule,
  deleteAlertRule,
  listAlertRules,
  updateAlertRule,
};
