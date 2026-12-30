const AppError = require('../../utils/AppError');
const Check = require('../checks/check.model');
const Incident = require('../incidents/incident.model');
const Service = require('../services/service.model');

const HALF_HOUR_MS = 30 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const serviceDefinitions = [
  { name: 'API', url: 'https://api.demo.invalid/health', intervalSec: 60, failThreshold: 2 },
  { name: 'Web app', url: 'https://app.demo.invalid', intervalSec: 120, failThreshold: 3 },
  { name: 'Payments worker', url: 'https://worker.demo.invalid/health', intervalSec: 300, failThreshold: 4 },
];

const outageIndexes = [
  new Set([90, 91, 92, 250, 251, 252]),
  new Set([150, 151, 152, 153]),
  new Set([280, 281, 282, 283, 284]),
];

function at(base, minutes) {
  return new Date(base.getTime() + minutes * 60 * 1000);
}

function timeline(openedAt, resolvedMinutes, actor, monitoringOnly = false) {
  const entries = [
    { type: 'opened', actor: null, message: 'Incident opened after repeated check failures', at: openedAt },
    { type: 'acknowledged', actor, message: 'Incident acknowledged', at: at(openedAt, 0.5) },
    { type: 'note', actor, message: 'Demo investigation note added', at: at(openedAt, 1) },
    { type: 'assigned', actor, message: 'Incident assigned to project admin', at: at(openedAt, 1.5) },
    { type: 'monitoring', actor: null, message: 'Service recovered; monitoring stability', at: at(openedAt, monitoringOnly ? 15 : Math.max(2, resolvedMinutes - 1)) },
  ];
  if (!monitoringOnly) {
    entries.push({ type: 'resolved', actor: null, message: 'Incident resolved after successful recovery checks', at: at(openedAt, resolvedMinutes) });
  }
  return entries;
}

function resolvedIncident(projectId, serviceId, actor, now, daysAgo, durationMinutes, severity) {
  const openedAt = new Date(now.getTime() - daysAgo * DAY_MS);
  return {
    project: projectId,
    service: serviceId,
    title: 'Demo service outage',
    status: 'resolved',
    severity,
    assignee: actor,
    openedAt,
    acknowledgedAt: at(openedAt, 0.5),
    resolvedAt: at(openedAt, durationMinutes),
    lastFailureAt: at(openedAt, 1),
    failureCount: 3,
    isActive: false,
    timeline: timeline(openedAt, durationMinutes, actor),
  };
}

async function createDemoData(projectId, actor) {
  if (await Service.exists({ project: projectId })) {
    throw new AppError('Project already has services', 409);
  }

  const now = new Date();
  const services = await Service.insertMany(serviceDefinitions.map((definition) => ({
    ...definition,
    project: projectId,
    demo: true,
    active: false,
    state: 'up',
    consecutiveFailures: 0,
    consecutiveSuccesses: 8,
    lastCheckedAt: now,
  })));

  const checks = [];
  const firstCheckedAt = new Date(now.getTime() - 335 * HALF_HOUR_MS);
  for (const [serviceIndex, service] of services.entries()) {
    for (let index = 0; index < 336; index += 1) {
      const failed = outageIndexes[serviceIndex].has(index);
      checks.push({
        service: service._id,
        status: failed ? 'down' : 'up',
        statusCode: failed ? null : 200,
        responseMs: failed ? 5000 : 80 + ((index * 37 + serviceIndex * 29) % 171),
        error: failed ? 'Connection timed out' : null,
        checkedAt: new Date(firstCheckedAt.getTime() + index * HALF_HOUR_MS),
      });
    }
  }
  await Check.insertMany(checks);

  const incidents = [
    resolvedIncident(projectId, services[0]._id, actor, now, 5, 4, 'minor'),
    resolvedIncident(projectId, services[1]._id, actor, now, 3, 18, 'major'),
    resolvedIncident(projectId, services[2]._id, actor, now, 1, 40, 'critical'),
  ];
  const monitoringOpenedAt = new Date(now.getTime() - 20 * 60 * 1000);
  incidents.push({
    project: projectId,
    service: services[0]._id,
    title: 'Demo recovery monitoring',
    status: 'monitoring',
    severity: 'major',
    assignee: actor,
    openedAt: monitoringOpenedAt,
    acknowledgedAt: at(monitoringOpenedAt, 0.5),
    lastFailureAt: at(monitoringOpenedAt, 1),
    failureCount: 2,
    isActive: true,
    timeline: timeline(monitoringOpenedAt, 0, actor, true),
  });
  await Incident.insertMany(incidents);

  return { servicesCreated: services.length, checksCreated: checks.length, incidentsCreated: incidents.length };
}

async function deleteDemoData(projectId) {
  const services = await Service.find({ project: projectId, demo: true }, { _id: 1 });
  const serviceIds = services.map((service) => service._id);
  if (serviceIds.length === 0) return { servicesRemoved: 0, checksRemoved: 0, incidentsRemoved: 0 };

  const [checks, incidents] = await Promise.all([
    Check.deleteMany({ service: { $in: serviceIds } }),
    Incident.deleteMany({ project: projectId, service: { $in: serviceIds } }),
  ]);
  const removedServices = await Service.deleteMany({ _id: { $in: serviceIds }, demo: true });
  return {
    servicesRemoved: removedServices.deletedCount,
    checksRemoved: checks.deletedCount,
    incidentsRemoved: incidents.deletedCount,
  };
}

module.exports = { createDemoData, deleteDemoData };
