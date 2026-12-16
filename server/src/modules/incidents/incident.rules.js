const { RECOVER_AFTER, STABLE_AFTER } = require('../../config/incident');

const ACTIONS = Object.freeze({
  NONE: 'NONE',
  OPEN: 'OPEN',
  RECORD_FAILURE: 'RECORD_FAILURE',
  TO_MONITORING: 'TO_MONITORING',
  TO_OPEN: 'TO_OPEN',
  RESOLVE: 'RESOLVE',
});

const allowedTransitions = Object.freeze({
  open: Object.freeze(['acknowledged', 'monitoring', 'resolved']),
  acknowledged: Object.freeze(['monitoring', 'resolved']),
  monitoring: Object.freeze(['open', 'resolved']),
  resolved: Object.freeze(['open']),
});

function decide(activeIncident, service, check, config = { RECOVER_AFTER, STABLE_AFTER }) {
  if (!service || !check) {
    return ACTIONS.NONE;
  }

  const failureThresholdReached = service.state === 'down' && check.status === 'down';
  const incident = activeIncident?.isActive === false ? null : activeIncident;

  if (!incident) {
    return failureThresholdReached ? ACTIONS.OPEN : ACTIONS.NONE;
  }

  if (incident.status === 'open' || incident.status === 'acknowledged') {
    if (failureThresholdReached) {
      return ACTIONS.RECORD_FAILURE;
    }
    if (check.status === 'up' && service.consecutiveSuccesses >= config.RECOVER_AFTER) {
      return ACTIONS.TO_MONITORING;
    }
    return ACTIONS.NONE;
  }

  if (incident.status === 'monitoring') {
    if (failureThresholdReached) {
      return ACTIONS.TO_OPEN;
    }
    if (check.status === 'up' && service.consecutiveSuccesses >= config.STABLE_AFTER) {
      return ACTIONS.RESOLVE;
    }
  }

  return ACTIONS.NONE;
}

module.exports = {
  ACTIONS,
  allowedTransitions,
  decide,
};
