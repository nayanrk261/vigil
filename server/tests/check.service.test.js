jest.mock('axios', () => ({
  request: jest.fn(),
}));
jest.mock('../src/modules/incidents/incident.model', () => ({
  create: jest.fn(),
  findOne: jest.fn(),
}));

const axios = require('axios');
const dns = require('node:dns/promises');
const mongoose = require('mongoose');
const Check = require('../src/modules/checks/check.model');
const Service = require('../src/modules/services/service.model');
const Incident = require('../src/modules/incidents/incident.model');
const { runCheck } = require('../src/modules/checks/check.service');

const originalNodeEnv = process.env.NODE_ENV;
const serviceId = new mongoose.Types.ObjectId();
const service = {
  _id: serviceId,
  url: 'https://example.com/health',
  method: 'GET',
  expectedStatus: 200,
  timeoutMs: 2000,
  failThreshold: 3,
};

beforeEach(() => {
  process.env.NODE_ENV = 'test';
  jest.clearAllMocks();
  jest.spyOn(Check, 'create').mockImplementation(async (data) => ({
    ...data,
    _id: new mongoose.Types.ObjectId(),
  }));
  jest.spyOn(Service, 'findOneAndUpdate').mockResolvedValue({});
  Incident.create.mockResolvedValue({ _id: new mongoose.Types.ObjectId() });
  Incident.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });
});

afterEach(() => {
  jest.restoreAllMocks();
  if (originalNodeEnv === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = originalNodeEnv;
  }
});

describe('runCheck', () => {
  it('records an expected HTTP response as up and atomically updates counters', async () => {
    axios.request.mockResolvedValue({ status: 200 });

    const result = await runCheck(service);

    expect(result).toMatchObject({ service: serviceId, status: 'up', statusCode: 200, error: null });
    expect(result._id).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(axios.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: service.url,
        timeout: 2000,
        validateStatus: expect.any(Function),
        maxRedirects: 0,
      })
    );
    expect(axios.request.mock.calls[0][0].validateStatus(500)).toBe(true);
    expect(Check.create).toHaveBeenCalledWith(expect.objectContaining({ status: 'up' }));
    expect(Service.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: serviceId },
      {
        $set: expect.objectContaining({ state: 'up', consecutiveFailures: 0 }),
        $inc: { consecutiveSuccesses: 1 },
      },
      { returnDocument: 'after' }
    );
  });

  it('records an unexpected HTTP response as down with its status code', async () => {
    axios.request.mockResolvedValue({ status: 500 });
    Service.findOneAndUpdate
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ consecutiveFailures: 1, state: 'unknown' });

    const result = await runCheck(service);

    expect(result).toMatchObject({
      status: 'down',
      statusCode: 500,
      error: 'Unexpected status code: 500',
    });
    expect(Check.create).toHaveBeenCalledWith(expect.objectContaining({ status: 'down', statusCode: 500 }));
  });

  it('normalizes timeout errors and never throws for rejected network requests', async () => {
    axios.request.mockRejectedValue(Object.assign(new Error('timeout of 2000ms exceeded'), {
      code: 'ECONNABORTED',
    }));
    Service.findOneAndUpdate
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ consecutiveFailures: 1, state: 'unknown' });

    await expect(runCheck(service)).resolves.toMatchObject({ status: 'down', error: 'timeout' });
  });

  it('preserves connection error codes for unavailable targets', async () => {
    axios.request.mockRejectedValue(
      Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:4000'), { code: 'ECONNREFUSED' })
    );
    Service.findOneAndUpdate
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ consecutiveFailures: 1, state: 'unknown' });

    await expect(runCheck(service)).resolves.toMatchObject({
      status: 'down',
      statusCode: null,
      error: 'ECONNREFUSED',
    });
  });

  it('marks down at the failure threshold and returns to up after a success', async () => {
    let consecutiveFailures = 0;
    let state = 'unknown';
    Service.findOneAndUpdate.mockImplementation(async (_filter, update) => {
      if (Array.isArray(update)) {
        consecutiveFailures += 1;
        if (consecutiveFailures >= service.failThreshold) state = 'down';
        return { consecutiveFailures, state };
      }
      if (update.$inc?.consecutiveSuccesses) {
        consecutiveFailures = 0;
        state = update.$set.state;
        return { consecutiveFailures, state };
      }
      return null;
    });

    axios.request.mockResolvedValue({ status: 500 });
    await runCheck(service);
    await runCheck(service);
    expect(state).toBe('unknown');

    await runCheck(service);
    expect(state).toBe('down');
    expect(consecutiveFailures).toBe(3);

    axios.request.mockResolvedValue({ status: 200 });
    await runCheck(service);
    expect(state).toBe('up');
    expect(consecutiveFailures).toBe(0);
  });

  it('uses one pipeline update against the current document threshold for failures', async () => {
    axios.request.mockResolvedValue({ status: 500 });

    await runCheck({ ...service, failThreshold: 10 });

    const failureUpdate = Service.findOneAndUpdate.mock.calls.find(([, update]) =>
      Array.isArray(update)
    );
    expect(failureUpdate).toBeDefined();
    expect(failureUpdate[0]).toEqual({ _id: serviceId });
    expect(failureUpdate[1][0].$set.consecutiveFailures).toEqual({
      $add: [{ $ifNull: ['$consecutiveFailures', 0] }, 1],
    });
    expect(failureUpdate[1][0].$set.state.$cond[0].$gte[1]).toEqual({
      $ifNull: ['$failThreshold', 3],
    });
    expect(failureUpdate[2]).toEqual({ returnDocument: 'after', updatePipeline: true });
    expect(Service.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });

  it('blocks production DNS results that resolve to private addresses', async () => {
    process.env.NODE_ENV = 'production';
    const dnsLookup = jest.spyOn(dns, 'lookup').mockResolvedValue([
      { address: '127.0.0.1', family: 4 },
    ]);
    axios.request.mockResolvedValue({ status: 200 });
    Service.findOneAndUpdate
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ consecutiveFailures: 1, state: 'unknown' });

    const result = await runCheck({ ...service, url: 'https://internal.example.com/health' });

    expect(dnsLookup).toHaveBeenCalledWith('internal.example.com', { all: true, verbatim: true });
    expect(axios.request).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'down', error: 'Blocked target address' });
  });

  it('never throws when persistence fails', async () => {
    axios.request.mockResolvedValue({ status: 200 });
    Check.create.mockRejectedValue(new Error('database unavailable'));
    Service.findOneAndUpdate.mockRejectedValue(new Error('database unavailable'));
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(runCheck(service)).resolves.toMatchObject({ status: 'up' });
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });
});
