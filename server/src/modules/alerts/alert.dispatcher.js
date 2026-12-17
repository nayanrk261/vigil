const AlertDelivery = require('./alertDelivery.model');
const AlertRule = require('./alertRule.model');
const Incident = require('../incidents/incident.model');
const Project = require('../projects/project.model');
const Service = require('../services/service.model');
const User = require('../auth/user.model');
const incidentEvents = require('../incidents/incident.events');
const { sendEmail } = require('./channels/email');
const { sendWebhook } = require('./channels/webhook');

const severityRank = Object.freeze({ minor: 0, major: 1, critical: 2 });
const dispatchEvents = ['opened', 'reopened', 'resolved'];
let started = false;
const listeners = new Map();

function eventKeyFor(event, incident) {
  const entryCount = incident.timeline?.length || 0;
  const latestAt = incident.timeline?.at(-1)?.at || incident.updatedAt || incident.openedAt;
  return `${incident._id}:${event}:${entryCount}:${new Date(latestAt).toISOString()}`;
}

async function buildPayload(event, incident, project, service) {
  const latestEntry = incident.timeline?.at(-1);
  let actor = null;
  if (latestEntry?.actor) {
    const user = await User.findById(latestEntry.actor).select('email');
    if (user) {
      actor = { id: user._id.toString(), email: user.email };
    }
  }

  return {
    event,
    incident: {
      id: incident._id.toString(),
      title: incident.title,
      status: incident.status,
      severity: incident.severity,
      openedAt: incident.openedAt,
      actor,
      lastMessage: latestEntry?.message || null,
    },
    service: { name: service.name, url: service.url },
    project: { name: project.name },
  };
}

async function recordAttempts(rule, incident, event, eventKey, attempts) {
  for (let index = 0; index < attempts.length; index += 1) {
    const attempt = attempts[index];
    try {
      await AlertDelivery.create({
        rule: rule._id,
        incident: incident._id,
        event,
        eventKey,
        attempt: index + 1,
        status: attempt.status,
        error: attempt.error || null,
      });
    } catch (error) {
      if (error.code !== 11000) {
        console.error(`Failed to write alert delivery: ${error.message}`);
      }
    }
  }
}

async function dispatchEvent(event, emittedIncident) {
  if (!dispatchEvents.includes(event) || !emittedIncident?._id) {
    return { delivered: 0, skipped: 0 };
  }

  const incident = await Incident.findById(emittedIncident._id);
  if (!incident) return { delivered: 0, skipped: 0 };

  const [project, service] = await Promise.all([
    Project.findById(incident.project).select('name members'),
    Service.findById(incident.service).select('name url'),
  ]);
  if (!project || !service) return { delivered: 0, skipped: 0 };

  const rules = await AlertRule.find({
    project: project._id,
    active: true,
    events: event,
  }).sort({ createdAt: 1 });
  const eventKey = eventKeyFor(event, incident);
  const payload = await buildPayload(event, incident, project, service);
  let delivered = 0;
  let skipped = 0;

  for (const rule of rules) {
    const stillMember = project.members.some((member) => member.user.equals(rule.user));
    const severityEligible = severityRank[rule.minSeverity] <= severityRank[incident.severity];
    if (!stillMember || !severityEligible) {
      skipped += 1;
      continue;
    }

    const existingDelivery = await AlertDelivery.exists({ rule: rule._id, eventKey });
    if (existingDelivery) {
      skipped += 1;
      continue;
    }

    let attempts;
    if (rule.channel === 'webhook') {
      attempts = await sendWebhook(rule.target, payload);
    } else {
      try {
        await sendEmail(rule.target, payload);
        attempts = [{ status: 'sent', error: null }];
      } catch (error) {
        attempts = [{ status: 'failed', error: error.code || error.message || 'Email delivery failed' }];
      }
    }

    await recordAttempts(rule, incident, event, eventKey, attempts);
    if (attempts.at(-1)?.status === 'sent') delivered += 1;
  }

  return { delivered, skipped };
}

function start() {
  if (started || process.env.NODE_ENV === 'test') {
    return false;
  }

  for (const event of dispatchEvents) {
    const listener = (incident) => {
      void dispatchEvent(event, incident).catch((error) => {
        console.error(`Alert dispatch failed for ${event}: ${error.message}`);
      });
    };
    listeners.set(event, listener);
    incidentEvents.on(event, listener);
  }
  started = true;
  return true;
}

function stop() {
  for (const [event, listener] of listeners) {
    incidentEvents.off(event, listener);
  }
  listeners.clear();
  started = false;
}

module.exports = {
  dispatchEvent,
  start,
  stop,
};
