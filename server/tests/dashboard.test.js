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
    expect(result.services[0]).toMatchObject({ name: 'API', uptimePct: 80, avgResponseMs: 125 });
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
  });
});
