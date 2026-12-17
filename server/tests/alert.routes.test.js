jest.mock('../src/modules/auth/user.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/projects/project.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/alerts/alertRule.model', () => ({
  countDocuments: jest.fn(),
  create: jest.fn(),
  deleteOne: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
}));

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/modules/auth/user.model');
const Project = require('../src/modules/projects/project.model');
const AlertRule = require('../src/modules/alerts/alertRule.model');

const originalNodeEnv = process.env.NODE_ENV;
const originalJwtSecret = process.env.JWT_SECRET;
const adminId = new mongoose.Types.ObjectId();
const memberId = new mongoose.Types.ObjectId();
const otherUserId = new mongoose.Types.ObjectId();
const projectId = new mongoose.Types.ObjectId();
const ruleId = new mongoose.Types.ObjectId();
let project;
let ownRule;

function auth(userId) {
  const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET);
  return { Authorization: `Bearer ${token}` };
}

function path(suffix = '') {
  return `/api/v1/projects/${projectId}/alert-rules${suffix}`;
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'alert-rule-test-secret';
  project = {
    _id: projectId,
    members: [
      { user: adminId, role: 'admin' },
      { user: memberId, role: 'developer' },
      { user: otherUserId, role: 'developer' },
    ],
  };
  ownRule = {
    _id: ruleId,
    project: projectId,
    user: memberId,
    channel: 'email',
    target: 'member@example.com',
    minSeverity: 'minor',
    events: ['opened', 'reopened', 'resolved'],
    active: true,
    save: jest.fn().mockResolvedValue(undefined),
  };
  User.findById.mockImplementation(async (id) => {
    const userId = new mongoose.Types.ObjectId(id);
    return {
      _id: userId,
      email: userId.equals(memberId) ? 'member@example.com' : 'user@example.com',
    };
  });
  Project.findById.mockResolvedValue(project);
  AlertRule.countDocuments.mockResolvedValue(0);
  AlertRule.create.mockImplementation(async (data) => ({ _id: ruleId, ...data }));
  AlertRule.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([ownRule]) });
  AlertRule.findOne.mockResolvedValue(ownRule);
  AlertRule.deleteOne.mockResolvedValue({ deletedCount: 1 });
});

afterEach(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
  if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalJwtSecret;
});

describe('alert-rule API', () => {
  it('lets any project member create their own email rule using their account email', async () => {
    const response = await request(app)
      .post(path())
      .set(auth(memberId))
      .send({ channel: 'email' });

    expect(response.status).toBe(201);
    expect(response.body.rule).toMatchObject({
      user: memberId.toString(),
      project: projectId.toString(),
      target: 'member@example.com',
      minSeverity: 'minor',
      events: ['opened', 'reopened', 'resolved'],
      active: true,
    });
  });

  it('validates webhook URLs and rejects localhost in production', async () => {
    process.env.NODE_ENV = 'production';
    const response = await request(app)
      .post(path())
      .set(auth(memberId))
      .send({ channel: 'webhook', target: 'http://localhost:9000/hook' });
    expect(response.status).toBe(400);
    expect(AlertRule.create).not.toHaveBeenCalled();
  });

  it('caps alert rules per user and project at ten', async () => {
    AlertRule.countDocuments.mockResolvedValue(10);

    const response = await request(app)
      .post(path())
      .set(auth(memberId))
      .send({ channel: 'email' });

    expect(response.status).toBe(409);
    expect(AlertRule.create).not.toHaveBeenCalled();
  });

  it('shows members only their own rules and admins all rules', async () => {
    const memberResponse = await request(app).get(path()).set(auth(memberId));
    expect(memberResponse.status).toBe(200);
    expect(AlertRule.find).toHaveBeenLastCalledWith({ project: projectId, user: memberId });

    const adminResponse = await request(app).get(path()).set(auth(adminId));
    expect(adminResponse.status).toBe(200);
    expect(AlertRule.find).toHaveBeenLastCalledWith({ project: projectId });
  });

  it('allows owners or admins to patch only active, minSeverity, and events', async () => {
    const response = await request(app)
      .patch(path(`/${ruleId}`))
      .set(auth(memberId))
      .send({ active: false, minSeverity: 'critical' });

    expect(response.status).toBe(200);
    expect(ownRule.active).toBe(false);
    expect(ownRule.minSeverity).toBe('critical');

    const invalid = await request(app)
      .patch(path(`/${ruleId}`))
      .set(auth(memberId))
      .send({ target: 'https://other.example.com' });
    expect(invalid.status).toBe(400);
  });

  it('forbids deleting another user\'s rule unless the actor is an admin', async () => {
    ownRule.user = otherUserId;
    const forbidden = await request(app).delete(path(`/${ruleId}`)).set(auth(memberId));
    expect(forbidden.status).toBe(403);
    expect(AlertRule.deleteOne).not.toHaveBeenCalled();

    const allowed = await request(app).delete(path(`/${ruleId}`)).set(auth(adminId));
    expect(allowed.status).toBe(204);
    expect(AlertRule.deleteOne).toHaveBeenCalledWith({ _id: ruleId, project: projectId });
  });
});
