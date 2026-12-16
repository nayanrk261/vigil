jest.mock('../src/modules/auth/user.model', () => ({
  findById: jest.fn(),
}));
jest.mock('../src/modules/projects/project.model', () => ({
  findById: jest.fn(),
}));

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/modules/auth/user.model');
const Project = require('../src/modules/projects/project.model');
const Service = require('../src/modules/services/service.model');
const Check = require('../src/modules/checks/check.model');

const originalNodeEnv = process.env.NODE_ENV;
const originalJwtSecret = process.env.JWT_SECRET;
let userId;
let projectId;
let serviceId;
let token;
let project;

beforeEach(() => {
  jest.restoreAllMocks();
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'service-endpoint-test-secret';
  userId = new mongoose.Types.ObjectId();
  projectId = new mongoose.Types.ObjectId();
  serviceId = new mongoose.Types.ObjectId();
  token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET);
  project = {
    _id: projectId,
    members: [{ user: userId, role: 'admin' }],
  };
  User.findById.mockResolvedValue({ _id: userId });
  Project.findById.mockResolvedValue(project);
  jest.spyOn(Service, 'countDocuments').mockResolvedValue(0);
  jest.spyOn(Service, 'create').mockImplementation(async (data) => new Service(data));
  jest.spyOn(Service, 'find').mockReturnValue({
    sort: jest.fn().mockResolvedValue([]),
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  if (originalNodeEnv === undefined) {
    delete process.env.NODE_ENV;
  } else {
    process.env.NODE_ENV = originalNodeEnv;
  }
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

function projectPath(suffix = '') {
  return `/api/v1/projects/${projectId}/services${suffix}`;
}

function withAuth(requestBuilder) {
  return requestBuilder.set('Authorization', `Bearer ${token}`);
}

describe('project service endpoints', () => {
  it('lets an admin create a service with defaults and ignores client state', async () => {
    const response = await withAuth(request(app).post(projectPath())).send({
      name: 'API',
      url: 'https://example.com/health',
      state: 'down',
      consecutiveFailures: 7,
    });

    expect(response.status).toBe(201);
    expect(response.body.service).toMatchObject({
      name: 'API',
      method: 'GET',
      expectedStatus: 200,
      intervalSec: 60,
      timeoutMs: 5000,
      failThreshold: 3,
      active: true,
      state: 'unknown',
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
    });
    expect(Service.create).toHaveBeenCalledWith({
      project: projectId,
      name: 'API',
      url: 'https://example.com/health',
      method: 'GET',
      expectedStatus: 200,
      intervalSec: 60,
      timeoutMs: 5000,
      failThreshold: 3,
      active: true,
    });
  });

  it('forbids developers from creating services but allows them to list services', async () => {
    project.members[0].role = 'developer';

    const createResponse = await withAuth(request(app).post(projectPath())).send({
      name: 'API',
      url: 'https://example.com',
    });
    expect(createResponse.status).toBe(403);
    expect(Service.countDocuments).not.toHaveBeenCalled();

    const listResponse = await withAuth(request(app).get(projectPath()));
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.services).toEqual([]);
    expect(Service.find).toHaveBeenCalledWith({ project: projectId });
  });

  it.each([
    { name: 'API', url: 'ftp://example.com' },
    { name: 'API', url: 'abc' },
    { name: 'API', url: 'https://example.com', intervalSec: 5 },
  ])('rejects invalid service configuration with HTTP 400', async (body) => {
    const response = await withAuth(request(app).post(projectPath())).send(body);
    expect(response.status).toBe(400);
    expect(Service.create).not.toHaveBeenCalled();
  });

  it('rejects the twenty-first service', async () => {
    Service.countDocuments.mockResolvedValue(20);

    const response = await withAuth(request(app).post(projectPath())).send({
      name: 'API',
      url: 'https://example.com',
    });

    expect(response.status).toBe(409);
    expect(Service.create).not.toHaveBeenCalled();
  });

  it('returns 404 for service ids that do not belong to this project', async () => {
    jest.spyOn(Service, 'findOne').mockResolvedValue(null);

    const response = await withAuth(request(app).get(projectPath(`/${serviceId}`)));

    expect(response.status).toBe(404);
    expect(Service.findOne).toHaveBeenCalledWith({ _id: serviceId.toString(), project: projectId });
  });

  it('allows admins to pause a service', async () => {
    const service = new Service({
      _id: serviceId,
      project: projectId,
      name: 'API',
      url: 'https://example.com',
    });
    jest.spyOn(service, 'save').mockResolvedValue(service);
    jest.spyOn(Service, 'findOne').mockResolvedValue(service);

    const response = await withAuth(request(app).patch(projectPath(`/${serviceId}`))).send({
      active: false,
      state: 'down',
    });

    expect(response.status).toBe(200);
    expect(response.body.service.active).toBe(false);
    expect(response.body.service.state).toBe('unknown');
    expect(service.active).toBe(false);
    expect(Service.findOne).toHaveBeenCalledWith({ _id: serviceId.toString(), project: projectId });
  });

  it('resets health state when the service target changes', async () => {
    const service = new Service({
      _id: serviceId,
      project: projectId,
      name: 'API',
      url: 'https://old.example.com',
      state: 'down',
      consecutiveFailures: 3,
      consecutiveSuccesses: 0,
    });
    jest.spyOn(service, 'save').mockResolvedValue(service);
    jest.spyOn(Service, 'findOne').mockResolvedValue(service);

    const response = await withAuth(request(app).patch(projectPath(`/${serviceId}`))).send({
      url: 'https://new.example.com',
    });

    expect(response.status).toBe(200);
    expect(service.state).toBe('unknown');
    expect(service.consecutiveFailures).toBe(0);
    expect(service.consecutiveSuccesses).toBe(0);
  });

  it('resets health state when resuming an inactive service', async () => {
    const service = new Service({
      _id: serviceId,
      project: projectId,
      name: 'API',
      url: 'https://example.com',
      active: false,
      state: 'down',
      consecutiveFailures: 3,
      consecutiveSuccesses: 0,
    });
    jest.spyOn(service, 'save').mockResolvedValue(service);
    jest.spyOn(Service, 'findOne').mockResolvedValue(service);

    const response = await withAuth(request(app).patch(projectPath(`/${serviceId}`))).send({
      active: true,
    });

    expect(response.status).toBe(200);
    expect(service.active).toBe(true);
    expect(service.state).toBe('unknown');
    expect(service.consecutiveFailures).toBe(0);
    expect(service.consecutiveSuccesses).toBe(0);
  });

  it('rejects empty service patches', async () => {
    const response = await withAuth(request(app).patch(projectPath(`/${serviceId}`))).send({});

    expect(response.status).toBe(400);
  });

  it('returns project-scoped check history newest first with a capped limit', async () => {
    const service = new Service({
      _id: serviceId,
      project: projectId,
      name: 'API',
      url: 'https://example.com',
    });
    const checks = [{ status: 'up' }];
    const limit = jest.fn().mockResolvedValue(checks);
    const sort = jest.fn().mockReturnValue({ limit });
    jest.spyOn(Service, 'findOne').mockResolvedValue(service);
    jest.spyOn(Check, 'find').mockReturnValue({ sort });

    const response = await withAuth(
      request(app).get(
        projectPath(`/${serviceId}/checks?from=2026-01-01T00:00:00.000Z&to=2026-01-02T00:00:00.000Z&limit=1000`)
      )
    );

    expect(response.status).toBe(200);
    expect(response.body.checks).toEqual(checks);
    expect(Service.findOne).toHaveBeenCalledWith({ _id: serviceId.toString(), project: projectId });
    expect(Check.find).toHaveBeenCalledWith({
      service: serviceId,
      checkedAt: {
        $gte: new Date('2026-01-01T00:00:00.000Z'),
        $lte: new Date('2026-01-02T00:00:00.000Z'),
      },
    });
    expect(sort).toHaveBeenCalledWith({ checkedAt: -1 });
    expect(limit).toHaveBeenCalledWith(500);
  });

  it('rejects localhost URLs in production', async () => {
    process.env.NODE_ENV = 'production';

    const response = await withAuth(request(app).post(projectPath())).send({
      name: 'Local API',
      url: 'http://localhost:4000',
    });

    expect(response.status).toBe(400);
  });
});
