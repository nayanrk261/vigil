jest.mock('../src/modules/alerts/alertDelivery.model', () => ({
  create: jest.fn(),
  exists: jest.fn(),
}));
jest.mock('../src/modules/alerts/alertRule.model', () => ({ find: jest.fn() }));
jest.mock('../src/modules/incidents/incident.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/projects/project.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/services/service.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/auth/user.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/alerts/channels/webhook', () => ({ sendWebhook: jest.fn() }));
jest.mock('../src/modules/alerts/channels/email', () => ({ sendEmail: jest.fn() }));

const mongoose = require('mongoose');
const AlertDelivery = require('../src/modules/alerts/alertDelivery.model');
const AlertRule = require('../src/modules/alerts/alertRule.model');
const Incident = require('../src/modules/incidents/incident.model');
const Project = require('../src/modules/projects/project.model');
const Service = require('../src/modules/services/service.model');
const User = require('../src/modules/auth/user.model');
const { sendWebhook } = require('../src/modules/alerts/channels/webhook');
const { sendEmail } = require('../src/modules/alerts/channels/email');
const incidentEvents = require('../src/modules/incidents/incident.events');
const dispatcher = require('../src/modules/alerts/alert.dispatcher');

const originalNodeEnv = process.env.NODE_ENV;
const ruleId = new mongoose.Types.ObjectId();
const incidentId = new mongoose.Types.ObjectId();
const projectId = new mongoose.Types.ObjectId();
const serviceId = new mongoose.Types.ObjectId();
const actorId = new mongoose.Types.ObjectId();
const ruleUserId = new mongoose.Types.ObjectId();
const at = new Date('2026-01-01T00:00:00.000Z');

function selected(value) {
  return { select: jest.fn().mockResolvedValue(value) };
}

const incident = {
  _id: incidentId,
  project: projectId,
  service: serviceId,
  title: 'API is down',
  status: 'resolved',
  severity: 'major',
  openedAt: at,
  timeline: [{ type: 'resolved', actor: actorId, message: 'Manually resolved.', at }],
};
const project = { _id: projectId, name: 'Vigil', members: [{ user: ruleUserId }] };
const service = { _id: serviceId, name: 'API', url: 'https://example.com/health' };
const rule = {
  _id: ruleId,
  project: projectId,
  user: ruleUserId,
  channel: 'webhook',
  target: 'https://hooks.example.com/vigil',
  minSeverity: 'minor',
  events: ['opened', 'resolved'],
};

beforeEach(() => {
  jest.clearAllMocks();
  process.env.NODE_ENV = 'test';
  incidentEvents.removeAllListeners();
  Incident.findById.mockResolvedValue(incident);
  Project.findById.mockReturnValue(selected(project));
  Service.findById.mockReturnValue(selected(service));
  AlertRule.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([rule]) });
  AlertDelivery.exists.mockResolvedValue(null);
  AlertDelivery.create.mockResolvedValue({});
  User.findById.mockReturnValue(selected({ _id: actorId, email: 'admin@example.com' }));
  sendWebhook.mockResolvedValue([{ status: 'sent', error: null }]);
  sendEmail.mockResolvedValue({ messageId: 'message-1' });
});

afterEach(() => {
  dispatcher.stop();
  incidentEvents.removeAllListeners();
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
});

describe('alert dispatcher', () => {
  it('sends one webhook per eligible active member rule and logs each attempt', async () => {
    sendWebhook.mockResolvedValue([
      { status: 'failed', error: 'ECONNRESET' },
      { status: 'sent', error: null },
    ]);

    const result = await dispatcher.dispatchEvent('resolved', incident);

    expect(sendWebhook).toHaveBeenCalledTimes(1);
    expect(sendWebhook).toHaveBeenCalledWith(
      rule.target,
      expect.objectContaining({
        event: 'resolved',
        incident: expect.objectContaining({
          id: incidentId.toString(),
          actor: { id: actorId.toString(), email: 'admin@example.com' },
          lastMessage: 'Manually resolved.',
        }),
        service: { name: 'API', url: service.url },
        project: { name: 'Vigil' },
      })
    );
    expect(AlertDelivery.create).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ rule: ruleId, incident: incidentId, event: 'resolved', attempt: 1, status: 'failed' })
    );
    expect(AlertDelivery.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ rule: ruleId, incident: incidentId, event: 'resolved', attempt: 2, status: 'sent' })
    );
    expect(result.delivered).toBe(1);
  });

  it('skips removed members, inactive/severity-ineligible rules, and duplicate event keys', async () => {
    AlertRule.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([
        rule,
        { ...rule, _id: new mongoose.Types.ObjectId(), user: new mongoose.Types.ObjectId() },
        { ...rule, _id: new mongoose.Types.ObjectId(), minSeverity: 'critical' },
      ]),
    });
    AlertDelivery.exists.mockResolvedValue({ _id: 'already-delivered' });

    const result = await dispatcher.dispatchEvent('resolved', incident);

    expect(sendWebhook).not.toHaveBeenCalled();
    expect(AlertDelivery.create).not.toHaveBeenCalled();
    expect(result.skipped).toBe(3);
  });

  it('logs failed webhook retries without throwing out of the dispatcher', async () => {
    sendWebhook.mockResolvedValue([
      { status: 'failed', error: 'ECONNREFUSED' },
      { status: 'failed', error: 'ECONNREFUSED' },
      { status: 'failed', error: 'ECONNREFUSED' },
    ]);

    await expect(dispatcher.dispatchEvent('opened', incident)).resolves.toMatchObject({ delivered: 0 });
    expect(AlertDelivery.create).toHaveBeenCalledTimes(3);
    expect(AlertDelivery.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'failed', error: 'ECONNREFUSED', attempt: 3 })
    );
  });

  it('registers event listeners once and never in test mode', () => {
    expect(dispatcher.start()).toBe(false);
    expect(incidentEvents.listenerCount('opened')).toBe(0);

    process.env.NODE_ENV = 'development';
    expect(dispatcher.start()).toBe(true);
    expect(dispatcher.start()).toBe(false);
    expect(incidentEvents.listenerCount('opened')).toBe(1);
  });

  it('handles a failing event listener without propagating it to the incident engine', () => {
    incidentEvents.on('opened', () => {
      throw new Error('test listener exception');
    });
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => incidentEvents.safeEmit('opened', incident)).not.toThrow();
    expect(error).toHaveBeenCalled();
  });

  it('isolates one broken rule and still dispatches the remaining rules', async () => {
    const first = { ...rule, _id: new mongoose.Types.ObjectId() };
    const second = { ...rule, _id: new mongoose.Types.ObjectId() };
    AlertRule.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([first, second]) });
    AlertDelivery.exists
      .mockRejectedValueOnce(new Error('delivery lookup failed'))
      .mockResolvedValueOnce(null);

    const result = await dispatcher.dispatchEvent('resolved', incident);

    expect(sendWebhook).toHaveBeenCalledTimes(1);
    expect(result.delivered).toBe(1);
    expect(result.skipped).toBe(1);
  });
});
