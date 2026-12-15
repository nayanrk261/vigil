const mongoose = require('mongoose');
const Project = require('../modules/projects/project.model');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const loadProject = asyncHandler(async (request, _response, next) => {
  const { projectId } = request.params;
  if (!mongoose.isValidObjectId(projectId)) {
    throw new AppError('Project not found', 404);
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw new AppError('Project not found', 404);
  }

  const membership = project.members.find((member) => member.user.equals(request.user._id));
  if (!membership) {
    throw new AppError('Project not found', 404);
  }

  request.project = project;
  request.membership = membership;
  next();
});

module.exports = loadProject;