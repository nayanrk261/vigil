jest.mock('../src/modules/checks/check.service', () => ({
  runCheck: jest.fn(),
}));

const mongoose = require('mongoose');
const Service = require('../src/modules/services/service.model');
const { runCheck } = require('../src/modules/checks/check.service');
const scheduler = require('../src/scheduler');

const originalNodeEnv = process.env.NODE_ENV;

beforeEach(() => {
  process.env.NODE_ENV = 'test';
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
  if (originalNodeEnv === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = originalNodeEnv;
  }
});

describe('service scheduler', () => {
  it('does not start a cron task in test mode', () => {
    expect(scheduler.start()).toBeNull();
  });

  it('claims due services before checking, in batches of at most ten', async () => {
    const dueServices = Array.from({ length: 12 }, (_, index) => ({
      _id: new mongoose.Types.ObjectId(),
      active: true,
      intervalSec: 30,
      lastCheckedAt: null,
      index,
    }));
    jest.spyOn(Service, 'find').mockResolvedValue(dueServices);
    jest.spyOn(Service, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
      const service = dueServices.find((entry) => entry._id.equals(filter._id));
      return { ...service, ...update.$set };
    });

    let activeChecks = 0;
    let peakChecks = 0;
    runCheck.mockImplementation(async (service) => {
      expect(service.lastCheckedAt).toBeInstanceOf(Date);
      activeChecks += 1;
      peakChecks = Math.max(peakChecks, activeChecks);
      await new Promise((resolve) => setTimeout(resolve, 5));
      activeChecks -= 1;
    });

    await scheduler.tick();

    expect(Service.find).toHaveBeenCalledWith(
      expect.objectContaining({
        active: true,
        $or: expect.any(Array),
      })
    );
    expect(Service.findOneAndUpdate).toHaveBeenCalledTimes(12);
    expect(runCheck).toHaveBeenCalledTimes(12);
    expect(peakChecks).toBeLessThanOrEqual(10);
  });

  it('does not overlap concurrent ticks', async () => {
    let finishQuery;
    jest.spyOn(Service, 'find').mockImplementation(
      () => new Promise((resolve) => {
        finishQuery = resolve;
      })
    );

    const firstTick = scheduler.tick();
    await scheduler.tick();
    expect(Service.find).toHaveBeenCalledTimes(1);
    finishQuery([]);
    await firstTick;
  });
});
