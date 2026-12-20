const mongoose = require('mongoose');
const User = require('../auth/user.model');
const Project = require('./project.model');
const AppError = require('../../utils/AppError');

async function createProject(user, data) {
  return Project.create({
    name: data.name,
    description: data.description,
    repoUrl: data.repoUrl,
    createdBy: user._id,
    members: [{ user: user._id, role: 'admin' }],
  });
}

async function updateProject(project, data) {
  for (const field of ['name', 'description', 'repoUrl']) {
    if (Object.hasOwn(data, field)) project[field] = data[field];
  }
  await project.save();
  return project;
}

function listProjects(userId) {
  return Project.find({ 'members.user': userId }).sort({ updatedAt: -1 });
}

async function addMember(project, { email, role }) {
  const user = await User.findOne({ email }).select('_id email');
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const alreadyMember = project.members.some((member) => member.user.equals(user._id));
  if (alreadyMember) {
    throw new AppError('User is already a project member', 409);
  }

  project.members.push({ user: user._id, role });
  await project.save();

  return { user: user._id, email: user.email, role };
}

function findMember(project, userId) {
  if (!mongoose.isValidObjectId(userId)) {
    throw new AppError('Project member not found', 404);
  }

  const member = project.members.find((entry) => entry.user.equals(userId));
  if (!member) {
    throw new AppError('Project member not found', 404);
  }

  return member;
}

async function changeRole(project, userId, role) {
  const member = findMember(project, userId);
  const adminCount = project.members.filter((entry) => entry.role === 'admin').length;

  if (member.role === 'admin' && role !== 'admin' && adminCount <= 1) {
    throw new AppError('A project must have at least one admin', 409);
  }

  member.role = role;
  await project.save();
  return { user: member.user, role: member.role };
}

async function removeMember(project, userId) {
  const member = findMember(project, userId);
  const adminCount = project.members.filter((entry) => entry.role === 'admin').length;

  if (member.role === 'admin' && adminCount <= 1) {
    throw new AppError('A project must have at least one admin', 409);
  }

  const memberIndex = project.members.indexOf(member);
  project.members.splice(memberIndex, 1);
  await project.save();
}

module.exports = {
  addMember,
  changeRole,
  createProject,
  listProjects,
  removeMember,
  updateProject,
};
