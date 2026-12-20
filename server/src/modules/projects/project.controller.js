const projectService = require('./project.service');

async function createProject(request, response) {
  const project = await projectService.createProject(request.user, request.body);
  response.status(201).json({ success: true, project });
}

async function listProjects(request, response) {
  const projects = await projectService.listProjects(request.user._id);
  response.status(200).json({ success: true, projects });
}

async function getProject(request, response) {
  await request.project.populate({ path: 'members.user', select: 'email' });
  response.status(200).json({ success: true, project: request.project });
}

async function updateProject(request, response) {
  const project = await projectService.updateProject(request.project, request.body);
  response.status(200).json({ success: true, project });
}

async function addMember(request, response) {
  const member = await projectService.addMember(request.project, request.body);
  response.status(201).json({ success: true, member });
}

async function changeRole(request, response) {
  const member = await projectService.changeRole(
    request.project,
    request.params.userId,
    request.body.role
  );
  response.status(200).json({ success: true, member });
}

async function removeMember(request, response) {
  await projectService.removeMember(request.project, request.params.userId);
  response.status(200).json({ success: true });
}

module.exports = {
  addMember,
  changeRole,
  createProject,
  getProject,
  listProjects,
  removeMember,
  updateProject,
};
