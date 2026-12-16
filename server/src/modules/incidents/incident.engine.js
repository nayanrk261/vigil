const Incident = require('./incident.model');
const { ACTIONS, decide } = require('./incident.rules');
const incidentEvents = require('./incident.events');

function timelineEntry(type, check) {
  const messages = {
    opened: `Incident opened after the service reached its failure threshold. Last check: ${check.error || 'No error details recorded.'}`,
    monitoring: 'Service recovered and entered the monitoring period.',
    reopened: 'Service failed again while under recovery monitoring.',
    resolved: 'Service remained healthy and the incident was resolved.',
  };

  return {
    type,
    actor: null,
    message: messages[type],
    at: check.checkedAt,
    check: check._id,
  };
}

async function evaluate(service, check) {
  const activeIncident = await Incident.findOne({ service: service._id, isActive: true }).select(
    'status isActive'
  );
  const action = decide(activeIncident, service, check);

  if (action === ACTIONS.NONE) {
    return { action, incident: activeIncident };
  }

  if (action === ACTIONS.OPEN) {
    try {
      const incident = await Incident.create({
        service: service._id,
        project: service.project,
        title: `${service.name} is down`,
        status: 'open',
        severity: 'major',
        openedAt: check.checkedAt,
        lastFailureAt: check.checkedAt,
        failureCount: service.consecutiveFailures,
        isActive: true,
        timeline: [timelineEntry('opened', check)],
      });
      incidentEvents.safeEmit('opened', incident);
      return { action, incident };
    } catch (error) {
      if (error.code === 11000) {
        return { action: ACTIONS.NONE, incident: null };
      }
      throw error;
    }
  }

  const filter = {
    _id: activeIncident._id,
    status: activeIncident.status,
    isActive: true,
  };
  let update;
  let eventName;

  if (action === ACTIONS.RECORD_FAILURE) {
    update = {
      $set: { lastFailureAt: check.checkedAt },
      $inc: { failureCount: 1 },
    };
  } else if (action === ACTIONS.TO_MONITORING) {
    eventName = 'monitoring';
    update = {
      $set: { status: 'monitoring' },
      $push: { timeline: timelineEntry(eventName, check) },
    };
  } else if (action === ACTIONS.TO_OPEN) {
    eventName = 'reopened';
    update = {
      $set: { status: 'open', lastFailureAt: check.checkedAt },
      $inc: { failureCount: 1 },
      $push: { timeline: timelineEntry(eventName, check) },
    };
  } else if (action === ACTIONS.RESOLVE) {
    eventName = 'resolved';
    update = {
      $set: {
        status: 'resolved',
        isActive: false,
        resolvedAt: check.checkedAt,
      },
      $push: { timeline: timelineEntry(eventName, check) },
    };
  }

  const incident = await Incident.findOneAndUpdate(filter, update, { returnDocument: 'after' });
  if (incident && eventName === 'reopened') {
    incidentEvents.safeEmit('reopened', incident);
  } else if (incident && eventName === 'resolved') {
    incidentEvents.safeEmit('resolved', incident);
  }

  return { action, incident };
}

module.exports = {
  evaluate,
};
