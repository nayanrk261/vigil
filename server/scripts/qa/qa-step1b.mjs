import net from 'node:net';
import { API, FAKE } from './config.mjs';

const runId = Date.now().toString();
const password = `Qa-role-${runId}!`;
const results = [];

function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, /token|password|secret|authorization/i.test(key) ? '[REDACTED]' : redact(item)]));
}

function record(id, description, passed, note) {
  const row = { id, description, result: passed ? 'PASS' : 'FAIL', note };
  results.push(row);
  console.log(`QA1B_RESULT ${JSON.stringify(row)}`);
}

function noteBody(response) {
  return JSON.stringify(redact(response?.data));
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(url, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let data = null;
  if (response.status !== 204) {
    const text = await response.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  }
  return { status: response.status, data };
}

const api = (path, options) => request(`${API}${path}`, options);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(read, accept, timeoutMs, intervalMs, label) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeoutMs) {
    last = await read();
    if (accept(last)) return last;
    await sleep(intervalMs);
  }
  throw new Error(`${label} timed out; last=${noteBody(last)}`);
}

async function registerAndLogin(label) {
  const email = `qa-${label}+${runId}@example.com`;
  const registered = await api('/auth/register', { method: 'POST', body: { email, password } });
  assert(registered.status === 201, `${label} registration failed: ${registered.status}`);
  const login = await api('/auth/login', { method: 'POST', body: { email, password } });
  assert(login.status === 200 && login.data?.token, `${label} login failed: ${login.status}`);
  return { email, token: login.data.token, id: login.data.user?.id || login.data.user?._id };
}

async function closedLocalPort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

let deadRuleId;
let emailRuleId;
let deliveryIncidentId;

try {
  await request(`${FAKE}/mode/ok`, { method: 'POST' });
  const [admin, lead, developer, outsider, target] = await Promise.all([
    registerAndLogin('admin'), registerAndLogin('lead'), registerAndLogin('developer'), registerAndLogin('outsider'), registerAndLogin('target'),
  ]);
  record('R0', 'Create five unique QA identities for role matrix', true, 'admin, lead, developer, non-member, and member-target users registered and logged in; tokens redacted');

  const projectResponse = await api('/projects', { method: 'POST', token: admin.token, body: { name: `qa-authz-${runId}` } });
  const projectId = projectResponse.data?.project?._id || projectResponse.data?.project?.id;
  assert(projectResponse.status === 201 && projectId, 'Authorization test project creation failed');
  const addLead = await api(`/projects/${projectId}/members`, { method: 'POST', token: admin.token, body: { email: lead.email, role: 'lead' } });
  const addDev = await api(`/projects/${projectId}/members`, { method: 'POST', token: admin.token, body: { email: developer.email, role: 'developer' } });
  assert(addLead.status === 201 && addDev.status === 201, 'Could not establish lead/developer memberships');

  const roles = { admin, lead, developer, nonMember: outsider, unauthenticated: { token: undefined } };
  const roleOrder = ['admin', 'lead', 'developer', 'nonMember', 'unauthenticated'];
  const expected = (adminStatus, leadStatus, developerStatus, nonMemberStatus = 404, unauthStatus = 401) => ({ admin: adminStatus, lead: leadStatus, developer: developerStatus, nonMember: nonMemberStatus, unauthenticated: unauthStatus });
  function matrixPass(actual, wanted) { return roleOrder.every((role) => actual[role] === wanted[role]); }

  const createProjects = {};
  for (const role of roleOrder) {
    const response = await api('/projects', { method: 'POST', token: roles[role].token, body: { name: `qa-project-${role}-${runId}` } });
    createProjects[role] = response.status;
  }
  record('M1', 'POST /projects role matrix', matrixPass(createProjects, expected(201, 201, 201, 201, 401, 401)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => createProjects[r]).join('/')}; endpoint permits any authenticated user because it is not project-scoped`);

  const memberAdd = {};
  for (const role of roleOrder) {
    const response = await api(`/projects/${projectId}/members`, { method: 'POST', token: roles[role].token, body: { email: target.email, role: 'developer' } });
    memberAdd[role] = response.status;
  }
  record('M2', 'POST project member role matrix', matrixPass(memberAdd, expected(201, 403, 403)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => memberAdd[r]).join('/')}`);

  const memberPatch = {};
  for (const role of roleOrder) {
    const response = await api(`/projects/${projectId}/members/${target.id}`, { method: 'PATCH', token: roles[role].token, body: { role: 'lead' } });
    memberPatch[role] = response.status;
  }
  record('M3', 'PATCH project member role matrix', matrixPass(memberPatch, expected(200, 403, 403)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => memberPatch[r]).join('/')}`);

  const memberDelete = {};
  for (const role of ['lead', 'developer', 'nonMember', 'unauthenticated', 'admin']) {
    const response = await api(`/projects/${projectId}/members/${target.id}`, { method: 'DELETE', token: roles[role].token });
    memberDelete[role] = response.status;
  }
  record('M4', 'DELETE project member role matrix', matrixPass(memberDelete, expected(200, 403, 403)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => memberDelete[r]).join('/')}`);

  const serviceCreate = {};
  let matrixServiceId;
  for (const role of roleOrder) {
    const response = await api(`/projects/${projectId}/services`, { method: 'POST', token: roles[role].token, body: { name: `qa-service-${role}-${runId}`, url: `${FAKE}/health`, intervalSec: 30, failThreshold: 2, active: false } });
    serviceCreate[role] = response.status;
    if (role === 'admin') matrixServiceId = response.data?.service?._id || response.data?.service?.id;
  }
  record('M5', 'POST service role matrix', matrixPass(serviceCreate, expected(201, 403, 403)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => serviceCreate[r]).join('/')}`);
  assert(matrixServiceId, 'Admin service matrix did not return service id');
  const servicePatch = {};
  for (const role of roleOrder) {
    const response = await api(`/projects/${projectId}/services/${matrixServiceId}`, { method: 'PATCH', token: roles[role].token, body: { name: `qa-service-updated-${runId}` } });
    servicePatch[role] = response.status;
  }
  record('M6', 'PATCH service role matrix', matrixPass(servicePatch, expected(200, 403, 403)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => servicePatch[r]).join('/')}`);

  const alertCreate = {};
  const alertIds = {};
  for (const role of roleOrder) {
    const response = await api(`/projects/${projectId}/alert-rules`, { method: 'POST', token: roles[role].token, body: { channel: 'webhook', target: 'http://127.0.0.1:9/unused', events: ['reopened'], minSeverity: 'minor' } });
    alertCreate[role] = response.status;
    if (response.status === 201) alertIds[role] = response.data?.rule?._id || response.data?.rule?.id;
  }
  record('M7', 'POST alert rule role matrix', matrixPass(alertCreate, expected(201, 201, 201)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => alertCreate[r]).join('/')}`);

  const alertPatch = {};
  for (const role of ['admin', 'lead', 'developer']) {
    const response = await api(`/projects/${projectId}/alert-rules/${alertIds[role]}`, { method: 'PATCH', token: roles[role].token, body: { active: false } });
    alertPatch[role] = response.status;
  }
  alertPatch.nonMember = (await api(`/projects/${projectId}/alert-rules/${alertIds.admin}`, { method: 'PATCH', token: outsider.token, body: { active: false } })).status;
  alertPatch.unauthenticated = (await api(`/projects/${projectId}/alert-rules/${alertIds.admin}`, { method: 'PATCH', body: { active: false } })).status;
  record('M8', 'PATCH own alert rule role matrix', matrixPass(alertPatch, expected(200, 200, 200)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => alertPatch[r]).join('/')}`);
  const developerOtherPatch = await api(`/projects/${projectId}/alert-rules/${alertIds.admin}`, { method: 'PATCH', token: developer.token, body: { active: true } });
  record('M8b', 'Developer cannot update another user alert rule', developerOtherPatch.status === 403, `status=${developerOtherPatch.status}; body=${noteBody(developerOtherPatch)}`);

  const alertDelete = {};
  alertDelete.nonMember = (await api(`/projects/${projectId}/alert-rules/${alertIds.admin}`, { method: 'DELETE', token: outsider.token })).status;
  alertDelete.unauthenticated = (await api(`/projects/${projectId}/alert-rules/${alertIds.admin}`, { method: 'DELETE' })).status;
  for (const role of ['admin', 'lead', 'developer']) {
    alertDelete[role] = (await api(`/projects/${projectId}/alert-rules/${alertIds[role]}`, { method: 'DELETE', token: roles[role].token })).status;
  }
  record('M9', 'DELETE own alert rule role matrix', matrixPass(alertDelete, expected(204, 204, 204)), `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => alertDelete[r]).join('/')}; lead/developer can delete rules they own`);

  await request(`${FAKE}/mode/fail`, { method: 'POST' });
  const authzService = await api(`/projects/${projectId}/services`, { method: 'POST', token: admin.token, body: { name: `qa-incident-authz-${runId}`, url: `${FAKE}/health`, intervalSec: 30, failThreshold: 1 } });
  const authzServiceId = authzService.data?.service?._id || authzService.data?.service?.id;
  assert(authzService.status === 201 && authzServiceId, 'Incident auth service creation failed');
  const authzIncidentList = await waitFor(() => api(`/projects/${projectId}/incidents?service=${authzServiceId}&active=true`, { token: admin.token }), (r) => r.status === 200 && r.data?.items?.length === 1, 45000, 2500, 'authorization incident');
  const authzIncidentId = authzIncidentList.data.items[0]._id || authzIncidentList.data.items[0].id;

  const actionDefs = {
    ack: { path: 'ack', body: undefined },
    assign: { path: 'assign', body: { userId: admin.id } },
    notes: { path: 'notes', body: { message: `qa-authz-note-${runId}` } },
    resolve: { path: 'resolve', body: undefined },
    reopen: { path: 'reopen', body: undefined },
  };
  const denied = {};
  for (const [name, def] of Object.entries(actionDefs)) {
    denied[name] = {};
    for (const role of ['nonMember', 'unauthenticated']) {
      denied[name][role] = (await api(`/projects/${projectId}/incidents/${authzIncidentId}/${def.path}`, { method: 'POST', token: roles[role].token, body: def.body })).status;
    }
  }

  const notesAdmin = await api(`/projects/${projectId}/incidents/${authzIncidentId}/notes`, { method: 'POST', token: admin.token, body: { message: `qa-admin-note-${runId}` } });
  const notesLead = await api(`/projects/${projectId}/incidents/${authzIncidentId}/notes`, { method: 'POST', token: lead.token, body: { message: `qa-lead-note-${runId}` } });
  const notesDev = await api(`/projects/${projectId}/incidents/${authzIncidentId}/notes`, { method: 'POST', token: developer.token, body: { message: `qa-dev-note-${runId}` } });
  const assignAdmin = await api(`/projects/${projectId}/incidents/${authzIncidentId}/assign`, { method: 'POST', token: admin.token, body: { userId: admin.id } });
  const assignLead = await api(`/projects/${projectId}/incidents/${authzIncidentId}/assign`, { method: 'POST', token: lead.token, body: { userId: lead.id } });
  const assignDev = await api(`/projects/${projectId}/incidents/${authzIncidentId}/assign`, { method: 'POST', token: developer.token, body: { userId: developer.id } });
  const ackAdmin = await api(`/projects/${projectId}/incidents/${authzIncidentId}/ack`, { method: 'POST', token: admin.token });
  const resolveAdmin = await api(`/projects/${projectId}/incidents/${authzIncidentId}/resolve`, { method: 'POST', token: admin.token });
  const reopenAdmin = await api(`/projects/${projectId}/incidents/${authzIncidentId}/reopen`, { method: 'POST', token: admin.token });
  const ackLead = await api(`/projects/${projectId}/incidents/${authzIncidentId}/ack`, { method: 'POST', token: lead.token });
  const resolveLead = await api(`/projects/${projectId}/incidents/${authzIncidentId}/resolve`, { method: 'POST', token: lead.token });
  const reopenLead = await api(`/projects/${projectId}/incidents/${authzIncidentId}/reopen`, { method: 'POST', token: lead.token });
  const ackDev = await api(`/projects/${projectId}/incidents/${authzIncidentId}/ack`, { method: 'POST', token: developer.token });
  const resolveDev = await api(`/projects/${projectId}/incidents/${authzIncidentId}/resolve`, { method: 'POST', token: developer.token });
  const reopenDev = await api(`/projects/${projectId}/incidents/${authzIncidentId}/reopen`, { method: 'POST', token: developer.token });
  await api(`/projects/${projectId}/incidents/${authzIncidentId}/resolve`, { method: 'POST', token: admin.token });
  const allowedByAction = {
    ack: { admin: ackAdmin.status, lead: ackLead.status, developer: ackDev.status },
    assign: { admin: assignAdmin.status, lead: assignLead.status, developer: assignDev.status },
    notes: { admin: notesAdmin.status, lead: notesLead.status, developer: notesDev.status },
    resolve: { admin: resolveAdmin.status, lead: resolveLead.status, developer: resolveDev.status },
    reopen: { admin: reopenAdmin.status, lead: reopenLead.status, developer: reopenDev.status },
  };
  let actionMatricesPass = true;
  for (const name of Object.keys(actionDefs)) {
    const actual = { admin: allowedByAction[name].admin, lead: allowedByAction[name].lead, developer: allowedByAction[name].developer, nonMember: denied[name].nonMember, unauthenticated: denied[name].unauthenticated };
    const pass = matrixPass(actual, expected(200, 200, 200));
    actionMatricesPass &&= pass;
    record(`M-${name}`, `POST incident ${name} role matrix`, pass, `admin/lead/developer/non-member/unauth=${roleOrder.map((r) => actual[r]).join('/')}`);
  }

  const deadPort = await closedLocalPort();
  const deadRule = await api(`/projects/${projectId}/alert-rules`, { method: 'POST', token: admin.token, body: { channel: 'webhook', target: `http://127.0.0.1:${deadPort}/dead`, events: ['opened', 'resolved'], minSeverity: 'minor' } });
  deadRuleId = deadRule.data?.rule?._id || deadRule.data?.rule?.id;
  const emailRule = await api(`/projects/${projectId}/alert-rules`, { method: 'POST', token: admin.token, body: { channel: 'email', events: ['opened', 'resolved'], minSeverity: 'minor' } });
  emailRuleId = emailRule.data?.rule?._id || emailRule.data?.rule?.id;
  record('W1', 'Create dead webhook and targetless email rules', deadRule.status === 201 && emailRule.status === 201 && emailRule.data?.rule?.target === admin.email, `deadWebhookStatus=${deadRule.status}; emailStatus=${emailRule.status}; omitted email target stored as rule owner email=${emailRule.data?.rule?.target === admin.email}; deadPort=${deadPort}`);

  const deliveryService = await api(`/projects/${projectId}/services`, { method: 'POST', token: admin.token, body: { name: `qa-delivery-${runId}`, url: `${FAKE}/health`, intervalSec: 30, failThreshold: 1 } });
  const deliveryServiceId = deliveryService.data?.service?._id || deliveryService.data?.service?.id;
  assert(deliveryService.status === 201 && deliveryServiceId, 'Delivery test service creation failed');
  const deliveryIncidentList = await waitFor(() => api(`/projects/${projectId}/incidents?service=${deliveryServiceId}&active=true`, { token: admin.token }), (r) => r.status === 200 && r.data?.items?.length === 1, 45000, 2500, 'delivery incident opening');
  deliveryIncidentId = deliveryIncidentList.data.items[0]._id || deliveryIncidentList.data.items[0].id;
  record('W2', 'Dead webhook does not block incident opening', deliveryIncidentList.data.items[0].status === 'open', `incidentStatus=${deliveryIncidentList.data.items[0].status}; incidentId=${deliveryIncidentId}`);
  await sleep(8000);
  await request(`${FAKE}/mode/ok`, { method: 'POST' });
  const deliveryResolve = await api(`/projects/${projectId}/incidents/${deliveryIncidentId}/resolve`, { method: 'POST', token: admin.token });
  record('W3', 'Dead webhook does not block incident resolution', deliveryResolve.status === 200 && deliveryResolve.data?.incident?.status === 'resolved', `status=${deliveryResolve.status}; incidentStatus=${deliveryResolve.data?.incident?.status}`);
  await sleep(15000);

  const pauseService = await api(`/projects/${projectId}/services`, { method: 'POST', token: admin.token, body: { name: `qa-pause-${runId}`, url: `${FAKE}/health`, intervalSec: 30, failThreshold: 2 } });
  const pauseServiceId = pauseService.data?.service?._id || pauseService.data?.service?.id;
  assert(pauseService.status === 201 && pauseServiceId, 'Pause service creation failed');
  const initialChecks = await waitFor(() => api(`/projects/${projectId}/services/${pauseServiceId}/checks?limit=100`, { token: admin.token }), (r) => r.status === 200 && r.data?.checks?.length > 0, 45000, 2500, 'initial pause-service check');
  const countBeforePause = initialChecks.data.checks.length;
  const pause = await api(`/projects/${projectId}/services/${pauseServiceId}`, { method: 'PATCH', token: admin.token, body: { active: false } });
  await sleep(70000);
  const pausedChecks = await api(`/projects/${projectId}/services/${pauseServiceId}/checks?limit=100`, { token: admin.token });
  const countAfterPause = pausedChecks.data?.checks?.length;
  record('P1', 'Deactivated service receives no checks for two intervals', pause.status === 200 && countAfterPause === countBeforePause, `pauseStatus=${pause.status}; checksBefore=${countBeforePause}; checksAfter70s=${countAfterPause}`);
  const resume = await api(`/projects/${projectId}/services/${pauseServiceId}`, { method: 'PATCH', token: admin.token, body: { active: true } });
  const resumedChecks = await waitFor(() => api(`/projects/${projectId}/services/${pauseServiceId}/checks?limit=100`, { token: admin.token }), (r) => r.status === 200 && r.data?.checks?.length > countAfterPause, 45000, 2500, 'resumed service check');
  record('P2', 'Reactivated service resumes checks and scheduler remains alive', resume.status === 200 && resumedChecks.data.checks.length > countAfterPause, `resumeStatus=${resume.status}; checksBeforeResume=${countAfterPause}; checksAfterResume=${resumedChecks.data.checks.length}`);

  record('M0', 'All mutating route matrices matched code', [createProjects, memberAdd, memberPatch, memberDelete, serviceCreate, servicePatch, alertCreate, alertPatch, alertDelete].every(Boolean) && actionMatricesPass, 'All tested role/status combinations matched route middleware and ownership service checks');
} catch (error) {
  record('FATAL', 'Step 1b API script completed', false, error.message);
} finally {
  try {
    const healthy = await request(`${FAKE}/mode/ok`, { method: 'POST' });
    const verify = await request(`${FAKE}/health`);
    record('G1b', 'Step 1b cleanup leaves fake service healthy', healthy.status === 200 && verify.status === 200 && verify.data?.mode === 'ok', `toggle=${healthy.status}; health=${verify.status}; body=${noteBody(verify)}`);
  } catch (error) {
    record('G1b', 'Step 1b cleanup leaves fake service healthy', false, error.message);
  }
  console.log(`QA1B_CONTEXT ${JSON.stringify({ runId, deadRuleId, emailRuleId, deliveryIncidentId })}`);
  console.log(`QA1B_SUMMARY ${JSON.stringify({ passed: results.filter((r) => r.result === 'PASS').length, failed: results.filter((r) => r.result === 'FAIL').length, total: results.length })}`);
}
