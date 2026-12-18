jest.mock('../src/modules/auth/user.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/projects/project.model', () => ({ findById: jest.fn() }));
jest.mock('../src/modules/incidents/incident.model', () => ({
  countDocuments: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
}));

const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/modules/auth/user.model');
const Project = require('../src/modules/projects/project.model');
const Incident = require('../src/modules/incidents/incident.model');
const incidentEvents = require('../src/modules/incidents/incident.events');

const originalJwtSecret = process.env.JWT_SECRET;
const adminId = new mongoose.Types.ObjectId();
const developerId = new mongoose.Types.ObjectId();
const leadId = new mongoose.Types.ObjectId();
const projectId = new mongoose.Types.ObjectId();
const incidentId = new mongoose.Types.ObjectId();
const assigneeId = new mongoose.Types.ObjectId();

let project;
let activeIncident;

function auth(userId) {
  const token = jwt.sign({ sub: userId.toString() }, process.env.JWT_SECRET);
  return { Authorization: `Bearer ${token}` };
}

function path(suffix = '') {
  return `/api/v1/projects/${projectId}/incidents${suffix}`;
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.JWT_SECRET = 'incident-action-test-secret';
  project = {
    _id: projectId,
    members: [
      { user: adminId, role: 'admin' },
      { user: developerId, role: 'developer' },
      { user: leadId, role: 'lead' },
      { user: assigneeId, role: 'developer' },
    ],
  };
  activeIncident = {
    _id: incidentId,
    project: projectId,
    service: new mongoose.Types.ObjectId(),
    title: 'API is down',
    status: 'open',
    isActive: true,
    assignee: null,
    timeline: [],
  };

  User.findById.mockImplementation((id) => {
    const user = {
      _id: new mongoose.Types.ObjectId(id),
      email: id.toString() === assigneeId.toString() ? 'assignee@example.com' : 'user@example.com',
    };
    return {
      select: jest.fn().mockResolvedValue(user),
      then: (resolve, reject) => Promise.resolve(user).then(resolve, reject),
    };
  });
  Project.findById.mockResolvedValue(project);
  Incident.countDocuments.mockResolvedValue(1);
  Incident.find.mockReturnValue({
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockResolvedValue([activeIncident]),
  });
  Incident.findOne.mockResolvedValue(activeIncident);
  Incident.findOneAndUpdate.mockImplementation(async (_filter, update) => ({
    ...activeIncident,
    ...update.$set,
    timeline: [...activeIncident.timeline, update.$push.timeline],
  }));
  incidentEvents.removeAllListeners();
});

afterEach(() => {
  jest.restoreAllMocks();
  incidentEvents.removeAllListeners();
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

describe('incident routes and actions', () => {
  it('lets an admin acknowledge an open incident, assigns the actor, and records the timeline', async () => {
    const acknowledgedListener = jest.fn();
    incidentEvents.on('acknowledged', acknowledgedListener);

    const response = await request(app)
      .post(path(`/${incidentId}/ack`))
      .set(auth(adminId));

    expect(response.status).toBe(200);
    expect(response.body.incident.status).toBe('acknowledged');
    expect(Incident.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: incidentId, project: projectId, status: 'open' }),
      expect.objectContaining({
        $set: expect.objectContaining({ status: 'acknowledged', assignee: adminId }),
        $push: { timeline: expect.objectContaining({ type: 'acknowledged', actor: adminId }) },
      }),
      { returnDocument: 'after' }
    );
    expect(acknowledgedListener).toHaveBeenCalledTimes(1);
  });

  it('returns 409 when an incident is acknowledged more than once', async () => {
    Incident.findOne.mockResolvedValue({ ...activeIncident, status: 'acknowledged' });

    const response = await request(app)
      .post(path(`/${incidentId}/ack`))
      .set(auth(adminId))
      .send({});

    expect(response.status).toBe(409);
    expect(Incident.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('lets a developer assign an incident to a project member', async () => {
    const response = await request(app)
      .post(path(`/${incidentId}/assign`))
      .set(auth(developerId))
      .send({ userId: assigneeId.toString() });

    expect(response.status).toBe(200);
    expect(Incident.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: incidentId, project: projectId }),
      expect.objectContaining({
        $set: expect.objectContaining({ assignee: assigneeId }),
        $push: {
          timeline: expect.objectContaining({
            type: 'assigned',
            actor: developerId,
            message: 'Incident assigned to assignee@example.com.',
          }),
        },
      }),
      { returnDocument: 'after' }
    );
  });

  it('rejects assignments to non-members and invalid ids', async () => {
    const nonMemberId = new mongoose.Types.ObjectId();
    const response = await request(app)
      .post(path(`/${incidentId}/assign`))
      .set(auth(developerId))
      .send({ userId: nonMemberId.toString() });
    expect(response.status).toBe(400);
    expect(Incident.findOneAndUpdate).not.toHaveBeenCalled();

    const invalidIdResponse = await request(app)
      .post(path(`/${incidentId}/assign`))
      .set(auth(developerId))
      .send({ userId: 'not-an-id' });
    expect(invalidIdResponse.status).toBe(400);
  });

  it('records a trimmed note on resolved incidents with the authenticated actor', async () => {
    Incident.findOne.mockResolvedValue({ ...activeIncident, status: 'resolved', isActive: false });

    const response = await request(app)
      .post(path(`/${incidentId}/notes`))
      .set(auth(developerId))
      .send({ message: '  Investigated after resolution  ' });

    expect(response.status).toBe(200);
    expect(Incident.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: incidentId, project: projectId }),
      {
        $set: {},
        $push: {
          timeline: expect.objectContaining({
            type: 'note',
            actor: developerId,
            message: 'Investigated after resolution',
            at: expect.any(Date),
          }),
        },
      },
      { returnDocument: 'after' }
    );
  });

  it('lets leads read and acknowledge incidents', async () => {
    const listResponse = await request(app).get(path()).set(auth(leadId));
    expect(listResponse.status).toBe(200);
    expect(listResponse.body).toMatchObject({ total: 1, page: 1, limit: 20 });
    expect(listResponse.body.items).toHaveLength(1);
    expect(listResponse.body.items[0]).toMatchObject({
      _id: incidentId.toString(),
      status: 'open',
    });

    const actionResponse = await request(app)
      .post(path(`/${incidentId}/ack`))
      .set(auth(leadId))
      .send({});
    expect(actionResponse.status).toBe(200);
    expect(actionResponse.body.incident.status).toBe('acknowledged');
  });

  it('resolves an incident and rejects acknowledging it afterward', async () => {
    const resolved = { ...activeIncident, status: 'resolved', isActive: false };
    Incident.findOneAndUpdate.mockResolvedValue(resolved);
    const resolvedListener = jest.fn();
    incidentEvents.on('resolved', resolvedListener);

    const response = await request(app)
      .post(path(`/${incidentId}/resolve`))
      .set(auth(adminId))
      .send({});
    expect(response.status).toBe(200);
    expect(response.body.incident.isActive).toBe(false);
    expect(resolvedListener).toHaveBeenCalledWith(resolved);

    Incident.findOne.mockResolvedValue(resolved);
    const acknowledgeResponse = await request(app)
      .post(path(`/${incidentId}/ack`))
      .set(auth(adminId))
      .send({});
    expect(acknowledgeResponse.status).toBe(409);
  });

  it('reopens resolved incidents and maps active-incident duplicate keys to 409', async () => {
    const resolved = { ...activeIncident, status: 'resolved', isActive: false };
    Incident.findOne.mockResolvedValue(resolved);
    const reopened = { ...activeIncident, status: 'open', isActive: true };
    Incident.findOneAndUpdate.mockResolvedValue(reopened);

    const response = await request(app)
      .post(path(`/${incidentId}/reopen`))
      .set(auth(adminId))
      .send({});
    expect(response.status).toBe(200);
    expect(response.body.incident.status).toBe('open');

    Incident.findOneAndUpdate.mockRejectedValue(Object.assign(new Error('duplicate key'), { code: 11000 }));
    const conflictResponse = await request(app)
      .post(path(`/${incidentId}/reopen`))
      .set(auth(adminId))
      .send({});
    expect(conflictResponse.status).toBe(409);
  });

  it('returns 404 for incidents from another project and 400 for malformed ids', async () => {
    Incident.findOne.mockReturnValue({
      populate: jest.fn().mockReturnThis(),
      then: (resolve, reject) => Promise.resolve(null).then(resolve, reject),
    });
    const missingResponse = await request(app).get(path(`/${incidentId}`)).set(auth(adminId));
    expect(missingResponse.status).toBe(404);

    const invalidResponse = await request(app).get(path('/bad-id')).set(auth(adminId));
    expect(invalidResponse.status).toBe(400);
  });

  it('filters and paginates incident lists', async () => {
    const response = await request(app)
      .get(path(`?status=open&service=${activeIncident.service}&limit=5&page=2`))
      .set(auth(adminId));

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ total: 1, page: 2, limit: 5 });
    expect(Incident.find).toHaveBeenCalledWith({
      project: projectId,
      status: 'open',
      service: activeIncident.service.toString(),
    });
    const query = Incident.find.mock.results[0].value;
    expect(query.populate).toHaveBeenNthCalledWith(1, 'service', 'name');
    expect(query.populate).toHaveBeenNthCalledWith(2, 'assignee', 'email');
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(query.skip).toHaveBeenCalledWith(5);
    expect(query.limit).toHaveBeenCalledWith(5);
  });

  it('populates detail references and shows whether an assignee remains a project member', async () => {
    const detail = {
      ...activeIncident,
      assignee: { _id: assigneeId, email: 'assignee@example.com' },
    };
    const query = {
      populate: jest.fn().mockReturnThis(),
      then: (resolve, reject) => Promise.resolve(detail).then(resolve, reject),
    };
    Incident.findOne.mockReturnValue(query);

    const response = await request(app).get(path(`/${incidentId}`)).set(auth(adminId));

    expect(response.status).toBe(200);
    expect(response.body.assigneeIsProjectMember).toBe(true);
    expect(query.populate).toHaveBeenNthCalledWith(1, 'service', 'name');
    expect(query.populate).toHaveBeenNthCalledWith(2, 'assignee', 'email');
    expect(query.populate).toHaveBeenNthCalledWith(3, 'timeline.actor', 'email');
  });
});
