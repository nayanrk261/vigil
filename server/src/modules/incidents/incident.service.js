const mongoose = require('mongoose');
const AppError = require('../../utils/AppError');
const User = require('../auth/user.model');
const Incident = require('./incident.model');
const incidentEvents = require('./incident.events');
const { allowedTransitions } = require('./incident.rules');
const { objectIdSchema, parseIncidentListQuery } = require('./incident.validation');

function timelineEntry(type, actor, message) {
  return { type, actor: actor || null, message, at: new Date() };
}

function assertIncidentId(incidentId) {
  if (!objectIdSchema.safeParse(incidentId).success) {
    throw new AppError('Invalid incident id', 400);
  }
}

async function getIncidentDocument(projectId, incidentId) {
  assertIncidentId(incidentId);

  const incident = await Incident.findOne({ _id: incidentId, project: projectId });
  if (!incident) {
    throw new AppError('Incident not found', 404);
  }
  return incident;
}

async function transition(
  projectId,
  incidentId,
  { actor, toStatus, set = {}, entry, assignActorWhenUnassigned = false }
) {
  const incident = await getIncidentDocument(projectId, incidentId);

  if (toStatus && !allowedTransitions[incident.status]?.includes(toStatus)) {
    throw new AppError(`Cannot transition incident from ${incident.status} to ${toStatus}`, 409);
  }

  const filter = {
    _id: incident._id,
    project: projectId,
  };
  if (toStatus) {
    filter.status = incident.status;
    filter.isActive = incident.isActive;
  }
  const updateSet = { ...set };
  if (assignActorWhenUnassigned) {
    filter.assignee = incident.assignee || null;
    if (!incident.assignee) {
      updateSet.assignee = actor;
    }
  }
  if (toStatus) {
    updateSet.status = toStatus;
  }

  try {
    const updated = await Incident.findOneAndUpdate(
      filter,
      { $set: updateSet, $push: { timeline: entry } },
      { returnDocument: 'after' }
    );
    if (updated) {
      return updated;
    }
  } catch (error) {
    if (error.code === 11000 && toStatus === 'open') {
      throw new AppError('An active incident already exists for this service', 409);
    }
    throw error;
  }

  const current = await Incident.findOne({ _id: incidentId, project: projectId }).select(
    'status isActive'
  );
  if (!current) {
    throw new AppError('Incident not found', 404);
  }
  throw new AppError('Incident state changed; retry the action', 409);
}

async function listIncidents(projectId, query) {
  const { status, active, service, page, limit } = parseIncidentListQuery(query);
  const filter = { project: projectId };
  if (status) filter.status = status;
  if (active !== undefined) filter.isActive = active;
  if (service) filter.service = service;

  const [items, total] = await Promise.all([
    Incident.find(filter)
      .populate('service', 'name')
      .populate('assignee', 'email')
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Incident.countDocuments(filter),
  ]);

  return { items, total, page, limit };
}

async function getIncident(projectId, incidentId) {
  assertIncidentId(incidentId);

  const incident = await Incident.findOne({ _id: incidentId, project: projectId })
    .populate('service', 'name')
    .populate('assignee', 'email')
    .populate('timeline.actor', 'email');
  if (!incident) {
    throw new AppError('Incident not found', 404);
  }
  return incident;
}

async function acknowledgeIncident(projectId, incidentId, actor) {
  const updated = await transition(projectId, incidentId, {
    actor,
    toStatus: 'acknowledged',
    set: { acknowledgedAt: new Date() },
    entry: timelineEntry('acknowledged', actor, 'Incident acknowledged.'),
    assignActorWhenUnassigned: true,
  });
  incidentEvents.safeEmit('acknowledged', updated);
  return updated;
}

async function assignIncident(projectId, projectMembers, incidentId, actor, userId) {
  if (!mongoose.isValidObjectId(userId)) {
    throw new AppError('Invalid assignee id', 400);
  }

  const assigneeId = new mongoose.Types.ObjectId(userId);
  const isProjectMember = projectMembers.some((member) => member.user.equals(assigneeId));
  if (!isProjectMember) {
    throw new AppError('Assignee must be a member of this project', 400);
  }
  const assignee = await User.findById(assigneeId).select('email');
  if (!assignee) {
    throw new AppError('Assignee not found', 404);
  }

  return transition(projectId, incidentId, {
    actor,
    set: { assignee: assigneeId },
    entry: timelineEntry('assigned', actor, `Incident assigned to ${assignee.email}.`),
  });
}

async function addIncidentNote(projectId, incidentId, actor, message) {
  return transition(projectId, incidentId, {
    actor,
    entry: timelineEntry('note', actor, message),
  });
}

async function resolveIncident(projectId, incidentId, actor) {
  const resolvedAt = new Date();
  const incident = await transition(projectId, incidentId, {
    actor,
    toStatus: 'resolved',
    set: { isActive: false, resolvedAt },
    entry: timelineEntry('resolved', actor, 'Incident manually resolved.'),
  });
  incidentEvents.safeEmit('resolved', incident);
  return incident;
}

async function reopenIncident(projectId, incidentId, actor) {
  const incident = await transition(projectId, incidentId, {
    actor,
    toStatus: 'open',
    set: { isActive: true, resolvedAt: null },
    entry: timelineEntry('reopened', actor, 'Incident manually reopened.'),
  });
  incidentEvents.safeEmit('reopened', incident);
  return incident;
}

module.exports = {
  acknowledgeIncident,
  addIncidentNote,
  assignIncident,
  getIncident,
  listIncidents,
  reopenIncident,
  resolveIncident,
  transition,
};
