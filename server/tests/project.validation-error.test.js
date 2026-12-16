jest.mock('../src/modules/auth/user.model', () => ({
  findOne: jest.fn(),
}));

const express = require('express');
const mongoose = require('mongoose');
const request = require('supertest');
const errorHandler = require('../src/middleware/errorHandler');
const User = require('../src/modules/auth/user.model');
const Project = require('../src/modules/projects/project.model');
const projectService = require('../src/modules/projects/project.service');

const app = express();
app.use(express.json());
app.post('/projects/:projectId/members', async (req, res, next) => {
  const creatorId = new mongoose.Types.ObjectId();
  const memberId = new mongoose.Types.ObjectId();
  const project = new Project({
    name: 'Vigil',
    createdBy: creatorId,
    members: [{ user: creatorId, role: 'admin' }],
  });
  User.findOne.mockReturnValue({
    select: jest.fn().mockResolvedValue({ _id: memberId, email: req.body.email }),
  });

  try {
    await projectService.addMember(project, req.body);
    res.sendStatus(201);
  } catch (error) {
    next(error);
  }
});
app.use(errorHandler);

describe('Mongoose validation errors', () => {
  it('returns HTTP 400 when an invalid role reaches project.save()', async () => {
    const response = await request(app)
      .post('/projects/project-id/members')
      .send({ email: 'member@example.com', role: 'owner' });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });
});
