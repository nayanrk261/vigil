const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const AlertRule = require('./alertRule.model');

async function createAlertRule(project, user, data) {
  const ruleCount = await AlertRule.countDocuments({ project: project._id, user: user._id });
  if (ruleCount >= 10) {
    throw new AppError('A user cannot have more than 10 alert rules in a project', 409);
  }

  const target = data.channel === 'email' ? data.target || user.email : data.target;
  return AlertRule.create({
    project: project._id,
    user: user._id,
    channel: data.channel,
    target,
    minSeverity: data.minSeverity,
    events: data.events,
    active: true,
  });
}

function listAlertRules(projectId, userId, isAdmin) {
  const filter = { project: projectId };
  if (!isAdmin) filter.user = userId;
  return AlertRule.find(filter).sort({ createdAt: -1 });
}

async function getOwnedRule(projectId, ruleId, userId, isAdmin) {
  if (!mongoose.isValidObjectId(ruleId)) {
    throw new AppError('Alert rule not found', 404);
  }
  const rule = await AlertRule.findOne({ _id: ruleId, project: projectId });
  if (!rule) {
    throw new AppError('Alert rule not found', 404);
  }
  if (!isAdmin && !rule.user.equals(userId)) {
    throw new AppError('Insufficient permissions to modify this alert rule', 403);
  }
  return rule;
}

async function updateAlertRule(projectId, ruleId, userId, isAdmin, data) {
  const rule = await getOwnedRule(projectId, ruleId, userId, isAdmin);
  for (const field of ['active', 'minSeverity', 'events']) {
    if (data[field] !== undefined) {
      rule[field] = data[field];
    }
  }
  await rule.save();
  return rule;
}

async function deleteAlertRule(projectId, ruleId, userId, isAdmin) {
  const rule = await getOwnedRule(projectId, ruleId, userId, isAdmin);
  await AlertRule.deleteOne({ _id: rule._id, project: projectId });
}

module.exports = {
  createAlertRule,
  deleteAlertRule,
  listAlertRules,
  updateAlertRule,
};
