const http = require('node:http');
const request = require('supertest');
const { app, mongoose } = require('./helpers/database');
const User = require('../../src/modules/auth/user.model');
const Project = require('../../src/modules/projects/project.model');
const Service = require('../../src/modules/services/service.model');
const Check = require('../../src/modules/checks/check.model');
const Incident = require('../../src/modules/incidents/incident.model');
const AlertRule = require('../../src/modules/alerts/alertRule.model');
const AlertDelivery = require('../../src/modules/alerts/alertDelivery.model');
const { evaluate } = require('../../src/modules/incidents/incident.engine');
const incidentService = require('../../src/modules/incidents/incident.service');
const { dispatchEvent } = require('../../src/modules/alerts/alert.dispatcher');
const dashboardService = require('../../src/modules/dashboard/dashboard.service');
const { registerSchema } = require('../../src/modules/auth/auth.validation');
const { createProjectSchema } = require('../../src/modules/projects/project.validation');
const { createServiceSchema } = require('../../src/modules/services/service.validation');

const strongPassword = 'Tq8#vLm2xPz9';

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

async function register(email, password = strongPassword) {
  const response = await request(app).post('/api/v1/auth/register').send({ email, password });
  expect(response.status).toBe(201);
  return response.body;
}

async function createProject(token, name = 'qa-integration') {
  const response = await request(app)
    .post('/api/v1/projects')
    .set(bearer(token))
    .send({ name });
  expect(response.status).toBe(201);
  return response.body.project;
}

async function addMember(token, projectId, email, role) {
  const response = await request(app)
    .post(`/api/v1/projects/${projectId}/members`)
    .set(bearer(token))
    .send({ email, role });
  expect(response.status).toBe(201);
}

async function makeService(projectId, overrides = {}) {
  return Service.create({
    project: projectId,
    name: 'qa-service',
    url: 'http://127.0.0.1:4000/health',
    failThreshold: 2,
    ...overrides,
  });
}

async function makeCheck(service, status, checkedAt = new Date(), responseMs = 10) {
  return Check.create({
    service: service._id,
    status,
    statusCode: status === 'up' ? 200 : 500,
    responseMs,
    error: status === 'up' ? null : 'qa-failure',
    checkedAt,
  });
}

async function evaluateResult(service, status, count, checkedAt = new Date()) {
  service.consecutiveFailures = status === 'down' ? count : 0;
  service.consecutiveSuccesses = status === 'up' ? count : 0;
  if (status === 'down' && count >= service.failThreshold) service.state = 'down';
  if (status === 'up') service.state = 'up';
  await service.save();
  const check = await makeCheck(service, status, checkedAt);
  return evaluate(service, check);
}

async function listen(statusCode) {
  const bodies = [];
  const server = http.createServer((incoming, response) => {
    const chunks = [];
    incoming.on('data', (chunk) => chunks.push(chunk));
    incoming.on('end', () => {
      bodies.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      response.writeHead(statusCode).end();
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    bodies,
    url: `http://127.0.0.1:${server.address().port}/hook`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function webhookContext(target, event = 'opened') {
  const user = await User.create({
    email: `qa-webhook-${new mongoose.Types.ObjectId()}@example.com`,
    passwordHash: 'not-used',
  });
  const project = await Project.create({
    name: 'qa-webhook',
    createdBy: user._id,
    members: [{ user: user._id, role: 'admin' }],
  });
  const service = await makeService(project._id);
  const incident = await Incident.create({
    project: project._id,
    service: service._id,
    title: 'qa incident',
    status: event === 'resolved' ? 'resolved' : 'open',
    severity: 'major',
    openedAt: new Date(),
    resolvedAt: event === 'resolved' ? new Date() : null,
    isActive: event !== 'resolved',
    timeline: [{ type: event, message: `qa ${event}`, at: new Date() }],
  });
  await AlertRule.create({
    project: project._id,
    user: user._id,
    channel: 'webhook',
    target,
    minSeverity: 'minor',
    events: [event],
    active: true,
  });
  return { incident, project, service };
}

describe('real MongoDB integration', () => {
  it('covers auth registration, login, duplicate, token, and password validation', async () => {
    const email = 'qa-auth@example.com';
    const registration = await register(email);
    expect(registration.token).toEqual(expect.any(String));

    const login = await request(app).post('/api/v1/auth/login').send({ email, password: strongPassword });
    expect(login.status).toBe(200);
    expect((await request(app).post('/api/v1/auth/login').send({ email, password: 'wrong-pass' })).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/register').send({ email, password: strongPassword })).status).toBe(409);
    expect((await request(app).get('/api/v1/auth/me').set(bearer('garbage'))).status).toBe(401);

    const weak = await request(app)
      .post('/api/v1/auth/register')
      .send({ email: 'qa-weak@example.com', password: 'p@ssw0rd99' });
    expect(weak.status).toBe(400);
    expect(weak.body.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'password', message: 'Choose a stronger password' }),
    ]));
  });

  it('enforces project roles, alert ownership and admin-only repository updates', async () => {
    const admin = await register('qa-admin@example.com');
    const developer = await register('qa-developer@example.com');
    const lead = await register('qa-lead@example.com');
    const outsider = await register('qa-outsider@example.com');
    const target = await register('qa-target@example.com');
    const project = await createProject(admin.token);
    await addMember(admin.token, project._id, developer.user.email, 'developer');
    await addMember(admin.token, project._id, lead.user.email, 'lead');

    expect((await request(app).get(`/api/v1/projects/${project._id}`).set(bearer(outsider.token))).status).toBe(404);
    expect((await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(bearer(developer.token))
      .send({ email: target.user.email, role: 'developer' })).status).toBe(403);
    expect((await request(app)
      .post(`/api/v1/projects/${project._id}/services`)
      .set(bearer(developer.token))
      .send({ name: 'qa', url: 'https://example.com' })).status).toBe(403);
    expect((await request(app)
      .patch(`/api/v1/projects/${project._id}`)
      .set(bearer(developer.token))
      .send({ repoUrl: 'https://github.com/qa/repo' })).status).toBe(403);
    expect((await request(app)
      .patch(`/api/v1/projects/${project._id}`)
      .set(bearer(admin.token))
      .send({ repoUrl: 'https://github.com/qa/repo.git' })).body.project.repoUrl).toBe('https://github.com/qa/repo');

    const memberUsers = [admin, lead, developer];
    for (const [index, member] of memberUsers.entries()) {
      const service = await makeService(project._id, { name: `qa-incident-${index}` });
      const incident = await Incident.create({
        project: project._id,
        service: service._id,
        title: 'qa role incident',
        status: 'open',
        severity: 'major',
        isActive: true,
        timeline: [{ type: 'opened', message: 'opened', at: new Date() }],
      });
      const response = await request(app)
        .post(`/api/v1/projects/${project._id}/incidents/${incident._id}/ack`)
        .set(bearer(member.token))
        .send({});
      expect(response.status).toBe(200);
    }

    const adminRule = await request(app)
      .post(`/api/v1/projects/${project._id}/alert-rules`)
      .set(bearer(admin.token))
      .send({ channel: 'email', events: ['opened'] });
    const developerRule = await request(app)
      .post(`/api/v1/projects/${project._id}/alert-rules`)
      .set(bearer(developer.token))
      .send({ channel: 'email', events: ['opened'] });
    expect(adminRule.status).toBe(201);
    expect(developerRule.status).toBe(201);

    const developerList = await request(app)
      .get(`/api/v1/projects/${project._id}/alert-rules`)
      .set(bearer(developer.token));
    expect(developerList.body.rules).toHaveLength(1);
    expect(developerList.body.rules[0]._id).toBe(developerRule.body.rule._id);
    expect((await request(app)
      .patch(`/api/v1/projects/${project._id}/alert-rules/${adminRule.body.rule._id}`)
      .set(bearer(developer.token))
      .send({ active: false })).status).toBe(403);
    expect((await request(app)
      .delete(`/api/v1/projects/${project._id}/alert-rules/${adminRule.body.rule._id}`)
      .set(bearer(developer.token))).status).toBe(403);
    expect((await request(app)
      .patch(`/api/v1/projects/${project._id}/alert-rules/${developerRule.body.rule._id}`)
      .set(bearer(developer.token))
      .send({ active: false })).status).toBe(200);
    expect((await request(app)
      .delete(`/api/v1/projects/${project._id}/alert-rules/${developerRule.body.rule._id}`)
      .set(bearer(admin.token))).status).toBe(204);
  });

  it('runs the incident lifecycle once and keeps timeline events ordered', async () => {
    const user = await User.create({ email: 'qa-engine@example.com', passwordHash: 'unused' });
    const project = await Project.create({
      name: 'qa-engine', createdBy: user._id, members: [{ user: user._id, role: 'admin' }],
    });
    const service = await makeService(project._id);
    const start = new Date('2026-12-20T00:00:00.000Z');

    expect((await evaluateResult(service, 'down', 1, start)).action).toBe('NONE');
    expect((await evaluateResult(service, 'down', 2, new Date(start.getTime() + 1000))).action).toBe('OPEN');
    expect((await evaluateResult(service, 'down', 3, new Date(start.getTime() + 2000))).action).toBe('RECORD_FAILURE');
    expect(await Incident.countDocuments({ service: service._id, isActive: true })).toBe(1);
    expect((await evaluateResult(service, 'up', 2, new Date(start.getTime() + 3000))).action).toBe('TO_MONITORING');
    expect((await evaluateResult(service, 'up', 5, new Date(start.getTime() + 4000))).action).toBe('RESOLVE');

    let incident = await Incident.findOne({ service: service._id });
    expect(incident.timeline.map((entry) => entry.type)).toEqual(['opened', 'monitoring', 'resolved']);
    await expect(incidentService.acknowledgeIncident(
      project._id.toString(), incident._id.toString(), user._id,
    ))
      .rejects.toMatchObject({ statusCode: 409 });
    await incidentService.reopenIncident(project._id.toString(), incident._id.toString(), user._id);
    incident = await Incident.findById(incident._id);
    expect(incident.status).toBe('open');
    expect(incident.timeline.map((entry) => entry.type)).toEqual(['opened', 'monitoring', 'resolved', 'reopened']);
  });

  it('uses the partial unique index to survive parallel incident opens', async () => {
    const user = await User.create({ email: 'qa-race@example.com', passwordHash: 'unused' });
    const project = await Project.create({
      name: 'qa-race', createdBy: user._id, members: [{ user: user._id, role: 'admin' }],
    });
    const service = await makeService(project._id, { state: 'down', consecutiveFailures: 2 });
    const check = await makeCheck(service, 'down');

    const results = await Promise.all(Array.from({ length: 8 }, () => evaluate(service, check)));
    expect(results.filter((result) => result.action === 'OPEN')).toHaveLength(1);
    expect(await Incident.countDocuments({ service: service._id, isActive: true })).toBe(1);
  });

  it('delivers webhooks once, avoids retrying 400, and retries dead ports three times', async () => {
    const successReceiver = await listen(204);
    try {
      const { incident } = await webhookContext(successReceiver.url);
      await dispatchEvent('opened', incident);
      await dispatchEvent('opened', incident);
      expect(successReceiver.bodies).toHaveLength(1);
    } finally {
      await successReceiver.close();
    }

    const badReceiver = await listen(400);
    try {
      const { incident } = await webhookContext(badReceiver.url);
      await dispatchEvent('opened', incident);
      expect(badReceiver.bodies).toHaveLength(1);
      expect(await AlertDelivery.countDocuments({ incident: incident._id })).toBe(1);
    } finally {
      await badReceiver.close();
    }

    const closedReceiver = await listen(204);
    const deadUrl = closedReceiver.url;
    await closedReceiver.close();
    const { incident } = await webhookContext(deadUrl);
    expect((await Incident.findById(incident._id)).status).toBe('open');
    await dispatchEvent('opened', incident);
    expect(await AlertDelivery.countDocuments({ incident: incident._id })).toBe(3);
    expect((await Incident.findById(incident._id)).status).toBe('open');
  });

  it('computes dashboard metrics and current UTC buckets from real data', async () => {
    const user = await User.create({ email: 'qa-dashboard@example.com', passwordHash: 'unused' });
    const project = await Project.create({
      name: 'qa-dashboard', createdBy: user._id, members: [{ user: user._id, role: 'admin' }],
    });
    const allDown = await makeService(project._id, { name: 'qa-all-down', state: 'down' });
    const mixed = await makeService(project._id, { name: 'qa-mixed', state: 'up' });
    const now = new Date();
    await makeCheck(allDown, 'down', now, 900);
    await makeCheck(mixed, 'up', now, 100);
    await makeCheck(mixed, 'down', now, 900);
    await makeCheck(mixed, 'up', now, 200);

    const oldOpened = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    const oldResolved = new Date(oldOpened.getTime() + 30 * 60 * 1000);
    const recentOpened = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const recentResolved = new Date(recentOpened.getTime() + 60 * 60 * 1000);
    await Incident.create({
      project: project._id, service: allDown._id, title: 'old', status: 'resolved', severity: 'major',
      isActive: false, openedAt: oldOpened, resolvedAt: oldResolved,
    });
    await Incident.create({
      project: project._id, service: mixed._id, title: 'recent', status: 'resolved', severity: 'major',
      isActive: false, openedAt: recentOpened, resolvedAt: recentResolved,
    });

    const summary24 = await dashboardService.getSummary(project._id.toString(), '24h');
    const summary7 = await dashboardService.getSummary(project._id.toString(), '7d');
    expect(summary24.services.find((item) => item.name === 'qa-all-down').avgResponseMs).toBeNull();
    expect(summary24.services.find((item) => item.name === 'qa-mixed').avgResponseMs).toBe(150);
    expect(summary24.incidents).toMatchObject({ resolvedInRange: 1, mttrMinutes: 60 });
    expect(summary7.incidents.resolvedInRange).toBe(2);

    const stats24 = await dashboardService.getServiceStats(project._id.toString(), mixed._id.toString(), '24h');
    const stats7 = await dashboardService.getServiceStats(project._id.toString(), mixed._id.toString(), '7d');
    const hour = new Date(now); hour.setUTCMinutes(0, 0, 0);
    const day = new Date(now); day.setUTCHours(0, 0, 0, 0);
    expect(stats24.buckets.at(-1)).toMatchObject({ t: hour, avgResponseMs: 150 });
    expect(stats7.buckets.at(-1)).toMatchObject({ t: day, avgResponseMs: 150 });
  });

  it('creates the incident uniqueness and check TTL indexes', async () => {
    const incidentIndexes = await Incident.collection.indexes();
    const checkIndexes = await Check.collection.indexes();
    expect(incidentIndexes).toEqual(expect.arrayContaining([
      expect.objectContaining({
        key: { service: 1 },
        unique: true,
        partialFilterExpression: { isActive: true },
      }),
    ]));
    expect(checkIndexes).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: { checkedAt: 1 }, expireAfterSeconds: 604800 }),
    ]));
  });

  it('seeds demo data that produces populated dashboard summary and stats', async () => {
    const admin = await register('qa-demo-data@example.com');
    const project = await createProject(admin.token, 'qa-demo-data');
    const seeded = await request(app)
      .post(`/api/v1/projects/${project._id}/demo-data`)
      .set(bearer(admin.token));
    expect(seeded.status).toBe(201);
    expect(seeded.body).toMatchObject({ servicesCreated: 3, checksCreated: 1008, incidentsCreated: 4 });

    const summary = await request(app)
      .get(`/api/v1/projects/${project._id}/summary?range=7d`)
      .set(bearer(admin.token));
    expect(summary.status).toBe(200);
    expect(summary.body.incidents.resolvedInRange).toBeGreaterThanOrEqual(3);
    expect(summary.body.services).toHaveLength(3);
    for (const service of summary.body.services) {
      expect(service).toMatchObject({ demo: true, active: false });
      expect(service.uptimePct).not.toBeNull();
      expect(service.avgResponseMs).not.toBeNull();
    }

    const stats = await request(app)
      .get(`/api/v1/projects/${project._id}/services/${summary.body.services[0].id}/stats?range=7d`)
      .set(bearer(admin.token));
    expect(stats.status).toBe(200);
    expect(stats.body.buckets.some((bucket) => bucket.uptimePct !== null)).toBe(true);
    expect(stats.body.buckets.some((bucket) => bucket.avgResponseMs !== null)).toBe(true);
  });

  it('rejects unknown fields in strict schemas and credential-bearing URLs', () => {
    expect(registerSchema.safeParse({
      email: 'qa-schema@example.com', password: strongPassword, admin: true,
    }).success).toBe(false);
    expect(createProjectSchema.safeParse({ name: 'qa-schema', owner: 'attacker' }).success).toBe(false);
    expect(createServiceSchema.safeParse({
      name: 'qa-service', url: 'http://user:pass@example.com/health',
    }).success).toBe(false);
  });
});
