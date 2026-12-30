const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const Check = require('../checks/check.model');
const Incident = require('../incidents/incident.model');
const Service = require('../services/service.model');

function rangeStart(range) {
  const now = new Date();
  const milliseconds = range === '7d' ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
  return new Date(now.getTime() - milliseconds);
}

function round(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  return Number(value.toFixed(digits));
}

async function getSummary(projectId, range) {
  const projectObjectId = new mongoose.Types.ObjectId(projectId);
  const since = rangeStart(range);
  const services = await Service.find({ project: projectObjectId }).sort({ name: 1 });
  const serviceIds = services.map((service) => service._id);

  const [uptimeRows, activeIncidentRows, resolvedIncidentStats] = await Promise.all([
    serviceIds.length
      ? Check.aggregate([
          { $match: { service: { $in: serviceIds }, checkedAt: { $gte: since } } },
          {
            $group: {
              _id: '$service',
              total: { $sum: 1 },
              up: { $sum: { $cond: [{ $eq: ['$status', 'up'] }, 1, 0] } },
              avgResponseMs: {
                $avg: { $cond: [{ $eq: ['$status', 'up'] }, '$responseMs', null] },
              },
            },
          },
        ])
      : [],
    Incident.aggregate([
      { $match: { project: projectObjectId, isActive: true } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Incident.aggregate([
      {
        $match: {
          project: projectObjectId,
          status: 'resolved',
          resolvedAt: { $gte: since },
          openedAt: { $exists: true },
        },
      },
      {
        $group: {
          _id: null,
          resolvedCount: { $sum: 1 },
          mttrMs: { $avg: { $subtract: ['$resolvedAt', '$openedAt'] } },
        },
      },
    ]),
  ]);

  const uptimeByService = new Map(uptimeRows.map((row) => [row._id.toString(), row]));
  const activeCounts = { open: 0, acknowledged: 0, monitoring: 0 };
  let openIncidentCount = 0;
  for (const row of activeIncidentRows) {
    if (row._id in activeCounts) activeCounts[row._id] = row.count;
    openIncidentCount += row.count;
  }

  const resolvedStats = resolvedIncidentStats[0] || { resolvedCount: 0, mttrMs: null };
  const serviceSummaries = services.map((service) => {
    const uptime = uptimeByService.get(service._id.toString());
    const uptimePct = uptime && uptime.total > 0 ? round((uptime.up / uptime.total) * 100) : null;
    return {
      id: service._id,
      name: service.name,
      state: service.state,
      active: service.active,
      demo: service.demo,
      uptimePct,
      avgResponseMs: uptime ? round(uptime.avgResponseMs) : null,
      lastCheckedAt: service.lastCheckedAt || null,
    };
  });

  const upCount = services.filter((service) => service.state === 'up').length;
  const downCount = services.filter((service) => service.state === 'down').length;

  return {
    range,
    totals: {
      services: services.length,
      up: upCount,
      down: downCount,
      openIncidents: openIncidentCount,
    },
    services: serviceSummaries,
    incidents: {
      activeByStatus: activeCounts,
      resolvedInRange: resolvedStats.resolvedCount,
      mttrMinutes: resolvedStats.mttrMs === null ? null : round(resolvedStats.mttrMs / 60000),
    },
  };
}

async function getServiceStats(projectId, serviceId, range) {
  if (!mongoose.isValidObjectId(serviceId)) {
    throw new AppError('Service not found', 404);
  }

  const projectObjectId = new mongoose.Types.ObjectId(projectId);
  const serviceObjectId = new mongoose.Types.ObjectId(serviceId);
  const service = await Service.findOne({ _id: serviceObjectId, project: projectObjectId });
  if (!service) {
    throw new AppError('Service not found', 404);
  }

  const unit = range === '7d' ? 'day' : 'hour';
  const bucketCount = range === '7d' ? 7 : 24;
  const end = new Date();
  if (unit === 'hour') end.setUTCMinutes(0, 0, 0);
  else end.setUTCHours(0, 0, 0, 0);

  const start = new Date(end);
  if (unit === 'hour') start.setUTCHours(start.getUTCHours() - (bucketCount - 1));
  else start.setUTCDate(start.getUTCDate() - (bucketCount - 1));

  const rows = await Check.aggregate([
    { $match: { service: serviceObjectId, checkedAt: { $gte: start } } },
    {
      $group: {
        _id: {
          $dateTrunc: { date: '$checkedAt', unit, timezone: 'UTC' },
        },
        total: { $sum: 1 },
        up: { $sum: { $cond: [{ $eq: ['$status', 'up'] }, 1, 0] } },
        avgResponseMs: {
          $avg: { $cond: [{ $eq: ['$status', 'up'] }, '$responseMs', null] },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const rowMap = new Map(rows.map((row) => [new Date(row._id).toISOString(), row]));

  const buckets = [];
  for (let index = 0; index < bucketCount; index += 1) {
    const bucket = new Date(start);
    if (unit === 'hour') bucket.setUTCHours(bucket.getUTCHours() + index);
    else bucket.setUTCDate(bucket.getUTCDate() + index);

    const row = rowMap.get(bucket.toISOString());
    buckets.push({
      t: bucket,
      uptimePct: row && row.total > 0 ? round((row.up / row.total) * 100) : null,
      avgResponseMs: row ? round(row.avgResponseMs) : null,
    });
  }

  return { range, buckets };
}

module.exports = {
  getSummary,
  getServiceStats,
};
