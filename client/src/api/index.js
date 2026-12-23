import { request } from './client.js';

export const idOf = (value) => (value && typeof value === 'object' ? value.id ?? value._id : value);

function withId(object) {
  if (!object || typeof object !== 'object') return object;
  return { ...object, id: idOf(object) };
}

function toList(data, ...keys) {
  if (Array.isArray(data)) return data;
  for (const key of keys) {
    if (Array.isArray(data?.[key])) return data[key];
  }
  return [];
}

function normalizeUser(user) {
  if (user && typeof user === 'object') return withId(user);
  return user ? { id: user, email: null } : null;
}

function normalizeService(service) {
  const normalized = withId(service);
  if (!normalized || typeof normalized !== 'object') return normalized;
  return {
    ...normalized,
    intervalSeconds: normalized.intervalSeconds ?? normalized.intervalSec,
    failureThreshold: normalized.failureThreshold ?? normalized.failThreshold,
  };
}

function normalizeAlertRule(rule) {
  const normalized = withId(rule);
  if (!normalized || typeof normalized !== 'object') return normalized;
  return {
    ...normalized,
    user: normalizeUser(normalized.user),
    enabled: normalized.enabled ?? normalized.active,
  };
}

// ---------- Auth ----------
export async function login(email, password) {
  const data = await request('/auth/login', { method: 'POST', body: { email, password } });
  return { token: data.token, user: normalizeUser(data.user) };
}

export async function register(email, password) {
  const data = await request('/auth/register', { method: 'POST', body: { email, password } });
  return { token: data.token ?? null, user: normalizeUser(data.user) };
}

export async function getMe() {
  const data = await request('/auth/me');
  return normalizeUser(data?.user ?? data);
}

// ---------- Projects and members ----------
function normalizeProject(project) {
  const normalized = withId(project?.project ?? project);
  normalized.members = (normalized.members || []).map((member) => ({
    ...member,
    user: normalizeUser(member.user),
  }));
  return normalized;
}

export async function listProjects() {
  const data = await request('/projects');
  return toList(data, 'projects', 'items').map(normalizeProject);
}

export async function createProject(body) {
  return normalizeProject(await request('/projects', { method: 'POST', body }));
}

export async function updateProject(projectId, body) {
  return normalizeProject(await request(`/projects/${projectId}`, { method: 'PATCH', body }));
}

export async function getProject(projectId) {
  return normalizeProject(await request(`/projects/${projectId}`));
}

export const addMember = (projectId, body) =>
  request(`/projects/${projectId}/members`, { method: 'POST', body });

export const changeMemberRole = (projectId, userId, role) =>
  request(`/projects/${projectId}/members/${userId}`, { method: 'PATCH', body: { role } });

export const removeMember = (projectId, userId) =>
  request(`/projects/${projectId}/members/${userId}`, { method: 'DELETE' });

export const loadDemoData = (projectId) =>
  request(`/projects/${projectId}/demo-data`, { method: 'POST' });

export const deleteDemoData = (projectId) =>
  request(`/projects/${projectId}/demo-data`, { method: 'DELETE' });

// ---------- Services and checks ----------
export async function listServices(projectId) {
  const data = await request(`/projects/${projectId}/services`);
  return toList(data, 'services', 'items').map(normalizeService);
}

export async function createService(projectId, body) {
  const payload = { ...body };
  if (payload.intervalSec === undefined) payload.intervalSec = payload.intervalSeconds;
  if (payload.failThreshold === undefined) payload.failThreshold = payload.failureThreshold;
  delete payload.intervalSeconds;
  delete payload.failureThreshold;
  const data = await request(`/projects/${projectId}/services`, { method: 'POST', body: payload });
  return normalizeService(data?.service ?? data);
}

export async function updateService(projectId, serviceId, body) {
  const payload = { ...body };
  if (payload.intervalSec === undefined) payload.intervalSec = payload.intervalSeconds;
  if (payload.failThreshold === undefined) payload.failThreshold = payload.failureThreshold;
  delete payload.intervalSeconds;
  delete payload.failureThreshold;
  const data = await request(`/projects/${projectId}/services/${serviceId}`, {
    method: 'PATCH',
    body: payload,
  });
  return normalizeService(data?.service ?? data);
}

export async function listChecks(projectId, serviceId, limit = 20) {
  const data = await request(`/projects/${projectId}/services/${serviceId}/checks`, {
    params: { limit },
  });
  return toList(data, 'checks', 'items').map((check) => ({
    ...withId(check),
    success: check.success ?? check.ok ?? (check.status === 'up'),
    responseTimeMs: check.responseTimeMs ?? check.responseMs,
  }));
}

// ---------- Dashboard ----------
export async function getSummary(projectId, range) {
  const raw = await request(`/projects/${projectId}/summary`, { params: { range } });
  const data = raw?.summary ?? raw ?? {};
  const services = toList(data.services, 'items').map((service) => ({
    ...service,
    id: service.id ?? service._id ?? service.serviceId,
  }));
  const totals = data.totals || {};
  const incidents = data.incidents || {};
  const active = incidents.active && typeof incidents.active === 'object' ? incidents.active : {};
  const activeCount =
    typeof incidents.active === 'number'
      ? incidents.active
      : Object.values(active).reduce((sum, value) => sum + (Number(value) || 0), 0);

  return {
    totals: {
      services: totals.services ?? services.length,
      up: totals.up ?? services.filter((service) => service.state === 'up').length,
      down: totals.down ?? services.filter((service) => service.state === 'down').length,
      openIncidents: totals.openIncidents ?? activeCount,
    },
    services,
    incidents: {
      active: incidents.active ?? incidents.activeByStatus ?? active,
      resolvedInRange: incidents.resolvedInRange ?? 0,
      mttrMinutes: incidents.mttrMinutes ?? null,
    },
  };
}

export async function getServiceStats(projectId, serviceId, range) {
  const data = await request(`/projects/${projectId}/services/${serviceId}/stats`, {
    params: { range },
  });
  return toList(data, 'buckets', 'series', 'stats', 'items', 'data').map((bucket) => ({
    t: bucket.t ?? bucket.bucket ?? bucket.time ?? bucket._id,
    uptimePct: bucket.uptimePct ?? null,
    avgResponseMs: bucket.avgResponseMs ?? null,
  }));
}

// ---------- Incidents ----------
function normalizeIncident(incident) {
  const normalized = withId(incident?.incident ?? incident);
  normalized.service = normalizeService(normalized.service);
  normalized.startedAt = normalized.startedAt ?? normalized.openedAt;
  normalized.assignee = normalized.assignee ? normalizeUser(normalized.assignee) : null;
  normalized.timeline = (normalized.timeline || []).map((entry) => ({
    ...entry,
    actor: entry.actor ? normalizeUser(entry.actor) : null,
  }));
  return normalized;
}

export async function listIncidents(projectId, query = {}) {
  const data = await request(`/projects/${projectId}/incidents`, { params: query });
  const items = toList(data, 'items', 'incidents').map(normalizeIncident);
  return {
    items,
    total: data?.total ?? items.length,
    page: data?.page ?? 1,
    limit: data?.limit ?? items.length,
  };
}

export async function getIncident(projectId, incidentId) {
  return normalizeIncident(await request(`/projects/${projectId}/incidents/${incidentId}`));
}

async function incidentAction(projectId, incidentId, action, body) {
  const data = await request(`/projects/${projectId}/incidents/${incidentId}/${action}`, {
    method: 'POST',
    body,
  });
  return normalizeIncident(data);
}

export const acknowledgeIncident = (projectId, incidentId) =>
  incidentAction(projectId, incidentId, 'ack');
export const resolveIncident = (projectId, incidentId) =>
  incidentAction(projectId, incidentId, 'resolve');
export const reopenIncident = (projectId, incidentId) =>
  incidentAction(projectId, incidentId, 'reopen');
export const assignIncident = (projectId, incidentId, userId) =>
  incidentAction(projectId, incidentId, 'assign', { userId });
export const addIncidentNote = (projectId, incidentId, message) =>
  incidentAction(projectId, incidentId, 'notes', { message });

// ---------- Alert rules ----------
export async function listAlertRules(projectId) {
  const data = await request(`/projects/${projectId}/alert-rules`);
  return toList(data, 'rules', 'alertRules', 'items').map(normalizeAlertRule);
}

export async function createAlertRule(projectId, body) {
  const { name: _name, enabled: _enabled, ...payload } = body;
  if (payload.channel === 'email' && !payload.target) delete payload.target;
  const data = await request(`/projects/${projectId}/alert-rules`, { method: 'POST', body: payload });
  return normalizeAlertRule(data?.rule ?? data);
}

export async function updateAlertRule(projectId, ruleId, body) {
  const payload = { ...body };
  if (payload.active === undefined && payload.enabled !== undefined) payload.active = payload.enabled;
  delete payload.enabled;
  const data = await request(`/projects/${projectId}/alert-rules/${ruleId}`, {
    method: 'PATCH',
    body: payload,
  });
  return normalizeAlertRule(data?.rule ?? data);
}

export const deleteAlertRule = (projectId, ruleId) =>
  request(`/projects/${projectId}/alert-rules/${ruleId}`, { method: 'DELETE' });
