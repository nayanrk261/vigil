jest.mock('../src/modules/services/service.model', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock('../src/modules/checks/check.model', () => ({ aggregate: jest.fn() }));
jest.mock('../src/modules/incidents/incident.model', () => ({ aggregate: jest.fn() }));

const mongoose = require('mongoose');
const Service = require('../src/modules/services/service.model');
const Check = require('../src/modules/checks/check.model');
const Incident = require('../src/modules/incidents/incident.model');
const dashboardService = require('../src/modules/dashboard/dashboard.service');

describe('dashboard aggregations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns service uptime, total, and incident summary shapes', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    const services = [{
      _id: serviceId,
      name: 'API',
      state: 'up',
      active: false,
      lastCheckedAt: new Date('2026-01-01T00:00:00.000Z'),
    }];
    Service.find.mockReturnValue({ sort: jest.fn().mockResolvedValue(services) });
    Check.aggregate
      .mockResolvedValueOnce([{ _id: serviceId, total: 10, up: 8, avgResponseMs: 125 }])
      .mockResolvedValueOnce([]);
    Incident.aggregate
      .mockResolvedValueOnce([{ _id: 'open', count: 2 }, { _id: 'acknowledged', count: 1 }])
      .mockResolvedValueOnce([{ resolvedCount: 3, mttrMs: 30 * 60000 }]);

    const result = await dashboardService.getSummary(projectId.toString(), '24h');

    expect(result.range).toBe('24h');
    expect(result.totals).toEqual({ services: 1, up: 1, down: 0, openIncidents: 3 });
    expect(result.services[0]).toMatchObject({
      name: 'API',
      active: false,
      uptimePct: 80,
      avgResponseMs: 125,
    });
    expect(result.incidents).toEqual({
      activeByStatus: { open: 2, acknowledged: 1, monitoring: 0 },
      resolvedInRange: 3,
      mttrMinutes: 30,
    });
  });

  it('returns null uptime for a service with no checks', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    Service.findOne.mockResolvedValue({ _id: serviceId, project: projectId });
    Check.aggregate.mockResolvedValue([]);

    const result = await dashboardService.getServiceStats(projectId.toString(), serviceId.toString(), '24h');

    expect(result.range).toBe('24h');
    expect(result.buckets).toHaveLength(24);
    expect(result.buckets.every((bucket) => bucket.uptimePct === null)).toBe(true);
  });

  it('returns null average response time when all checks are down', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    Service.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([{ _id: serviceId, name: 'API', state: 'down' }]),
    });
    Check.aggregate.mockResolvedValue([{ _id: serviceId, total: 3, up: 0, avgResponseMs: null }]);
    Incident.aggregate.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    const result = await dashboardService.getSummary(projectId.toString(), '24h');

    expect(result.services[0]).toMatchObject({ uptimePct: 0, avgResponseMs: null });
  });

  it('returns null average response time for a stats bucket whose checks are all down', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    const firstBucket = new Date();
    firstBucket.setUTCMinutes(0, 0, 0);
    firstBucket.setUTCHours(firstBucket.getUTCHours() - 23);
    Service.findOne.mockResolvedValue({ _id: serviceId, project: projectId });
    Check.aggregate.mockResolvedValue([{
      _id: firstBucket,
      total: 2,
      up: 0,
      avgResponseMs: null,
    }]);

    const result = await dashboardService.getServiceStats(projectId.toString(), serviceId.toString(), '24h');

    expect(result.buckets[0]).toMatchObject({ uptimePct: 0, avgResponseMs: null });
  });

  it('reports an average based only on successful checks for mixed results', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    Service.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([{ _id: serviceId, name: 'API', state: 'down' }]),
    });
    // The aggregate value represents two up checks at 100 ms and 200 ms; the
    // down check response time is excluded by the pipeline.
    Check.aggregate.mockResolvedValue([{ _id: serviceId, total: 3, up: 2, avgResponseMs: 150 }]);
    Incident.aggregate.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    const result = await dashboardService.getSummary(projectId.toString(), '24h');

    expect(result.services[0]).toMatchObject({ uptimePct: 66.67, avgResponseMs: 150 });
  });

  it('rejects invalid service ids and range values', async () => {
    await expect(
      dashboardService.getServiceStats(new mongoose.Types.ObjectId().toString(), 'bad-id', '24h')
    ).rejects.toMatchObject({ statusCode: 404 });

    const { validateDashboardQuery } = require('../src/modules/dashboard/dashboard.validation');
    expect(() => validateDashboardQuery({ range: '30d' })).toThrow();
  });

  it('uses ObjectId values in service and project aggregations', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    Service.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([{ _id: serviceId, name: 'API', state: 'up' }]) });
    Check.aggregate.mockResolvedValue([]);
    Incident.aggregate.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    await dashboardService.getSummary(projectId.toString(), '24h');

    const uptimePipeline = Check.aggregate.mock.calls[0][0];
    expect(uptimePipeline[0].$match.service.$in[0]).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(uptimePipeline[1].$group.avgResponseMs).toEqual({
      $avg: { $cond: [{ $eq: ['$status', 'up'] }, '$responseMs', null] },
    });
  });

  it('filters resolved incident metrics by resolvedAt within the requested range', async () => {
    const now = new Date('2026-12-19T12:00:00.000Z');
    const projectId = new mongoose.Types.ObjectId();
    jest.useFakeTimers();
    jest.setSystemTime(now);

    try {
      Service.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([]) });
      Incident.aggregate.mockResolvedValueOnce([]).mockResolvedValueOnce([]);

      await dashboardService.getSummary(projectId.toString(), '24h');

      const incidentMetricsPipeline = Incident.aggregate.mock.calls[1][0];
      const match = incidentMetricsPipeline[0].$match;
      expect(match.resolvedAt).toEqual({
        $gte: new Date('2026-12-18T12:00:00.000Z'),
      });
      expect(match.resolvedAt).not.toHaveProperty('$exists');
    } finally {
      jest.useRealTimers();
    }
  });

  it('uses the successful-check condition in the per-service stats pipeline', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    Service.findOne.mockResolvedValue({ _id: serviceId, project: projectId });
    Check.aggregate.mockResolvedValue([]);

    await dashboardService.getServiceStats(projectId.toString(), serviceId.toString(), '24h');

    const statsPipeline = Check.aggregate.mock.calls[0][0];
    expect(statsPipeline[1].$group.avgResponseMs).toEqual({
      $avg: { $cond: [{ $eq: ['$status', 'up'] }, '$responseMs', null] },
    });
  });

  it('aligns 24h stats to complete UTC hours including the current hour', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-19T15:30:00.000Z'));

    try {
      Service.findOne.mockResolvedValue({ _id: serviceId, project: projectId });
      Check.aggregate.mockResolvedValue([{
        _id: new Date('2026-12-19T15:00:00.000Z'),
        total: 2,
        up: 2,
        avgResponseMs: 75,
      }]);

      const result = await dashboardService.getServiceStats(
        projectId.toString(),
        serviceId.toString(),
        '24h'
      );

      expect(result.buckets[0].t).toEqual(new Date('2026-12-18T16:00:00.000Z'));
      expect(result.buckets[23]).toMatchObject({
        t: new Date('2026-12-19T15:00:00.000Z'),
        uptimePct: 100,
        avgResponseMs: 75,
      });
      const pipeline = Check.aggregate.mock.calls[0][0];
      expect(pipeline[0].$match.checkedAt.$gte).toEqual(
        new Date('2026-12-18T16:00:00.000Z')
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('aligns 7d stats to complete UTC days including the current day', async () => {
    const projectId = new mongoose.Types.ObjectId();
    const serviceId = new mongoose.Types.ObjectId();
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-19T15:30:00.000Z'));

    try {
      Service.findOne.mockResolvedValue({ _id: serviceId, project: projectId });
      Check.aggregate.mockResolvedValue([{
        _id: new Date('2026-12-19T00:00:00.000Z'),
        total: 3,
        up: 2,
        avgResponseMs: 90,
      }]);

      const result = await dashboardService.getServiceStats(
        projectId.toString(),
        serviceId.toString(),
        '7d'
      );

      expect(result.buckets[0].t).toEqual(new Date('2026-12-13T00:00:00.000Z'));
      expect(result.buckets[6]).toMatchObject({
        t: new Date('2026-12-19T00:00:00.000Z'),
        uptimePct: 66.67,
        avgResponseMs: 90,
      });
      const pipeline = Check.aggregate.mock.calls[0][0];
      expect(pipeline[0].$match.checkedAt.$gte).toEqual(
        new Date('2026-12-13T00:00:00.000Z')
      );
    } finally {
      jest.useRealTimers();
    }
  });
});
