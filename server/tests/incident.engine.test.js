jest.mock('../src/modules/incidents/incident.model', () => ({
  create: jest.fn(),
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
}));

const Incident = require('../src/modules/incidents/incident.model');
const incidentEvents = require('../src/modules/incidents/incident.events');
const { ACTIONS } = require('../src/modules/incidents/incident.rules');
const { evaluate } = require('../src/modules/incidents/incident.engine');

const service = {
  _id: 'service-1',
  project: 'project-1',
  name: 'API',
  state: 'down',
  consecutiveFailures: 3,
  consecutiveSuccesses: 0,
};
const check = {
  _id: 'check-1',
  status: 'down',
  checkedAt: new Date('2026-01-01T00:00:00.000Z'),
};

beforeEach(() => {
  jest.clearAllMocks();
  incidentEvents.removeAllListeners();
  Incident.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });
  Incident.findOneAndUpdate.mockResolvedValue(null);
});

describe('incident engine', () => {
  it('creates and emits a new incident when the service is down', async () => {
    const created = { _id: 'incident-1', status: 'open', isActive: true };
    const openedListener = jest.fn();
    incidentEvents.on('opened', openedListener);
    Incident.create.mockResolvedValue(created);

    const result = await evaluate(service, { ...check, error: 'HTTP status 500' });

    expect(result).toEqual({ action: ACTIONS.OPEN, incident: created });
    expect(Incident.create).toHaveBeenCalledWith(
      expect.objectContaining({
        service: service._id,
        project: service.project,
        title: 'API is down',
        status: 'open',
        severity: 'major',
        failureCount: 3,
        timeline: [
          expect.objectContaining({
            type: 'opened',
            actor: null,
            at: check.checkedAt,
            check: check._id,
            message: expect.stringContaining('HTTP status 500'),
          }),
        ],
      })
    );
    expect(openedListener).toHaveBeenCalledWith(created);
  });

  it('ignores a duplicate-key race while opening an incident', async () => {
    Incident.create.mockRejectedValue({ code: 11000 });

    await expect(evaluate(service, check)).resolves.toEqual({
      action: ACTIONS.NONE,
      incident: null,
    });
  });

  it('increments failure count without adding a timeline item for each failure', async () => {
    const active = { _id: 'incident-1', status: 'open', isActive: true };
    Incident.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(active) });
    Incident.findOneAndUpdate.mockResolvedValue(active);

    const result = await evaluate(service, check);

    expect(result.action).toBe(ACTIONS.RECORD_FAILURE);
    expect(Incident.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: active._id, status: 'open', isActive: true },
      {
        $set: { lastFailureAt: check.checkedAt },
        $inc: { failureCount: 1 },
      },
      { returnDocument: 'after' }
    );
  });

  it('transitions open incidents to monitoring atomically and records the change', async () => {
    const active = { _id: 'incident-1', status: 'open', isActive: true };
    const updated = { ...active, status: 'monitoring' };
    Incident.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(active) });
    Incident.findOneAndUpdate.mockResolvedValue(updated);

    const result = await evaluate(
      { ...service, state: 'up', consecutiveSuccesses: 2 },
      { ...check, status: 'up' }
    );

    expect(result.action).toBe(ACTIONS.TO_MONITORING);
    expect(Incident.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: active._id, status: 'open', isActive: true },
      expect.objectContaining({
        $set: { status: 'monitoring' },
        $push: { timeline: expect.objectContaining({ type: 'monitoring', actor: null, at: expect.any(Date) }) },
      }),
      { returnDocument: 'after' }
    );
  });

  it('reopens monitoring incidents and emits reopened', async () => {
    const active = { _id: 'incident-1', status: 'monitoring', isActive: true };
    const updated = { ...active, status: 'open' };
    const reopenedListener = jest.fn();
    incidentEvents.on('reopened', reopenedListener);
    Incident.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(active) });
    Incident.findOneAndUpdate.mockResolvedValue(updated);

    const result = await evaluate(service, check);

    expect(result.action).toBe(ACTIONS.TO_OPEN);
    expect(Incident.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: active._id, status: 'monitoring', isActive: true },
      expect.objectContaining({
        $set: { status: 'open', lastFailureAt: check.checkedAt },
        $inc: { failureCount: 1 },
        $push: { timeline: expect.objectContaining({ type: 'reopened', actor: null }) },
      }),
      { returnDocument: 'after' }
    );
    expect(reopenedListener).toHaveBeenCalledWith(updated);
  });

  it('resolves stable monitoring incidents and emits resolved', async () => {
    const active = { _id: 'incident-1', status: 'monitoring', isActive: true };
    const updated = { ...active, status: 'resolved', isActive: false };
    const resolvedListener = jest.fn();
    incidentEvents.on('resolved', resolvedListener);
    Incident.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(active) });
    Incident.findOneAndUpdate.mockResolvedValue(updated);

    const result = await evaluate(
      { ...service, state: 'up', consecutiveSuccesses: 5 },
      { ...check, status: 'up' }
    );

    expect(result.action).toBe(ACTIONS.RESOLVE);
    expect(Incident.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: active._id, status: 'monitoring', isActive: true },
      expect.objectContaining({
        $set: expect.objectContaining({ status: 'resolved', isActive: false }),
        $push: { timeline: expect.objectContaining({ type: 'resolved', actor: null }) },
      }),
      { returnDocument: 'after' }
    );
    expect(resolvedListener).toHaveBeenCalledWith(updated);
  });

  it('does not throw when an event listener throws', async () => {
    incidentEvents.on('opened', () => {
      throw new Error('listener failure');
    });
    Incident.create.mockResolvedValue({ _id: 'incident-2' });
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(evaluate(service, { ...check, error: 'HTTP status 500' })).resolves.toMatchObject({
      action: ACTIONS.OPEN,
      incident: { _id: 'incident-2' },
    });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Incident event listener failed'));
  });
});
