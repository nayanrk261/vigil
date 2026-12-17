const incidentService = require('./incident.service');

async function listIncidents(request, response) {
  response.status(200).json(await incidentService.listIncidents(request.project._id, request.query));
}

async function getIncident(request, response) {
  const incident = await incidentService.getIncident(
    request.project._id,
    request.params.incidentId
  );
  const assigneeIsProjectMember = incident.assignee
    ? request.project.members.some((member) => member.user.equals(incident.assignee._id))
    : null;
  response.status(200).json({ incident, assigneeIsProjectMember });
}

async function acknowledgeIncident(request, response) {
  const incident = await incidentService.acknowledgeIncident(
    request.project._id,
    request.params.incidentId,
    request.user._id
  );
  response.status(200).json({ incident });
}

async function assignIncident(request, response) {
  const incident = await incidentService.assignIncident(
    request.project._id,
    request.project.members,
    request.params.incidentId,
    request.user._id,
    request.body.userId
  );
  response.status(200).json({ incident });
}

async function addIncidentNote(request, response) {
  const incident = await incidentService.addIncidentNote(
    request.project._id,
    request.params.incidentId,
    request.user._id,
    request.body.message
  );
  response.status(200).json({ incident });
}

async function resolveIncident(request, response) {
  const incident = await incidentService.resolveIncident(
    request.project._id,
    request.params.incidentId,
    request.user._id
  );
  response.status(200).json({ incident });
}

async function reopenIncident(request, response) {
  const incident = await incidentService.reopenIncident(
    request.project._id,
    request.params.incidentId,
    request.user._id
  );
  response.status(200).json({ incident });
}

module.exports = {
  acknowledgeIncident,
  addIncidentNote,
  assignIncident,
  getIncident,
  listIncidents,
  reopenIncident,
  resolveIncident,
};
