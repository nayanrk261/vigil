jest.mock('../src/middleware/auth', () => (request, _response, next) => {
  request.user = { _id: 'user-id' };
  next();
});

jest.mock('../src/middleware/loadProject', () => (request, _response, next) => {
  const role = request.get('x-project-role');
  if (role === 'non-member') {
    const error = new Error('Project not found');
    error.statusCode = 404;
    return next(error);
  }
  request.project = { _id: request.params.projectId };
  request.membership = { role };
  return next();
});

jest.mock('../src/modules/alerts/alert.routes', () => require('express').Router());
jest.mock('../src/modules/incidents/incident.routes', () => require('express').Router());
jest.mock('../src/modules/services/service.routes', () => require('express').Router());
jest.mock('../src/modules/dashboard/dashboard.routes', () => require('express').Router());

jest.mock('../src/modules/projects/project.controller', () => ({
  addMember: (_request, response) => response.sendStatus(201),
  changeRole: (_request, response) => response.sendStatus(200),
  createProject: (_request, response) => response.sendStatus(201),
  createDemoData: (_request, response) => response.sendStatus(201),
  deleteDemoData: (_request, response) => response.sendStatus(200),
  getProject: (_request, response) => response.sendStatus(200),
  listProjects: (_request, response) => response.sendStatus(200),
  removeMember: (_request, response) => response.sendStatus(200),
  updateProject: (request, response) => response.status(200).json({ project: request.body }),
}));

jest.mock('../src/modules/projects/demo-data.controller', () => ({
  createDemoData: (_request, response) => response.sendStatus(201),
  deleteDemoData: (_request, response) => response.sendStatus(200),
}));

const express = require('express');
const request = require('supertest');
const errorHandler = require('../src/middleware/errorHandler');
const projectRoutes = require('../src/modules/projects/project.routes');

const app = express();
app.use(express.json());
app.use('/projects', projectRoutes);
app.use(errorHandler);

describe('PATCH /projects/:projectId authorization', () => {
  it('allows admins to update a repository URL', async () => {
    const response = await request(app)
      .patch('/projects/507f1f77bcf86cd799439011')
      .set('x-project-role', 'admin')
      .send({ repoUrl: 'https://github.com/owner/repo' });

    expect(response.status).toBe(200);
    expect(response.body.project.repoUrl).toBe('https://github.com/owner/repo');
  });

  it.each(['developer', 'lead'])('returns 403 for a %s', async (role) => {
    const response = await request(app)
      .patch('/projects/507f1f77bcf86cd799439011')
      .set('x-project-role', role)
      .send({ repoUrl: 'https://github.com/owner/repo' });

    expect(response.status).toBe(403);
  });

  it('conceals the project from non-members with 404', async () => {
    const response = await request(app)
      .patch('/projects/507f1f77bcf86cd799439011')
      .set('x-project-role', 'non-member')
      .send({ repoUrl: 'https://github.com/owner/repo' });

    expect(response.status).toBe(404);
  });
});

describe('demo data route authorization', () => {
  it.each([
    ['post', 201],
    ['delete', 200],
  ])('allows admins to %s demo data', async (method, expectedStatus) => {
    const response = await request(app)[method]('/projects/507f1f77bcf86cd799439011/demo-data')
      .set('x-project-role', 'admin');
    expect(response.status).toBe(expectedStatus);
  });

  it.each([
    ['post', 'developer'], ['post', 'lead'], ['delete', 'developer'], ['delete', 'lead'],
  ])('returns 403 for %s as a %s', async (method, role) => {
    const response = await request(app)[method]('/projects/507f1f77bcf86cd799439011/demo-data')
      .set('x-project-role', role);
    expect(response.status).toBe(403);
  });

  it('conceals demo data routes from non-members', async () => {
    const response = await request(app)
      .delete('/projects/507f1f77bcf86cd799439011/demo-data')
      .set('x-project-role', 'non-member');
    expect(response.status).toBe(404);
  });
});
