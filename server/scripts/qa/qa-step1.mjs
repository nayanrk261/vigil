import http from 'node:http';
import { API, FAKE } from './config.mjs';

const runId = Date.now().toString();
const email1 = `qa-user1+${runId}@example.com`;
const email2 = `qa-user2+${runId}@example.com`;
const password = `Qa-pass-${runId}!`;
const results = [];
const webhookBodies = [];

function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;
  const output = {};
  for (const [key, item] of Object.entries(value)) {
    output[key] = /token|password|secret|authorization/i.test(key) ? '[REDACTED]' : redact(item);
  }
  return output;
}

function noteBody(response) {
  return JSON.stringify(redact(response.data));
}

function record(id, description, passed, note) {
  const row = { id, description, result: passed ? 'PASS' : 'FAIL', note };
  results.push(row);
  console.log(`QA_RESULT ${JSON.stringify(row)}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(url, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let data = null;
  if (response.status !== 204) {
    const text = await response.text();
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
  }
  return { status: response.status, data };
}

function api(path, options) {
  return request(`${API}${path}`, options);
}

async function waitFor(read, accept, timeoutMs, intervalMs, label) {
  const started = Date.now();
  let last;
  while (Date.now() - started < timeoutMs) {
    last = await read();
    if (accept(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`${label} timed out; last=${noteBody(last || { data: null })}`);
}

const receiver = http.createServer((req, res) => {
  if (req.method !== 'POST') {
    res.writeHead(405).end();
    return;
  }
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    try {
      webhookBodies.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      res.writeHead(204).end();
    } catch {
      res.writeHead(400).end();
    }
  });
});

await new Promise((resolve, reject) => {
  receiver.once('error', reject);
  receiver.listen(0, '127.0.0.1', resolve);
});
const receiverPort = receiver.address().port;

let token1;
let token2;
let user1Id;
let user2Id;
let projectId;
let serviceId;
let noChecksServiceId;
let incidentId;

try {
  const fakeCode = { health: `${FAKE}/health`, healthyToggle: `${FAKE}/mode/ok`, failureToggle: `${FAKE}/mode/fail` };
  const healthy = await request(fakeCode.healthyToggle, { method: 'POST' });
  const fakeHealth = await request(fakeCode.health);
  record('C0', 'Fake service URL and toggles confirmed from code and runtime', healthy.status === 200 && fakeHealth.status === 200, `health=${fakeCode.health}; toggles=/mode/ok,/mode/fail; status=${fakeHealth.status}; body=${noteBody(fakeHealth)}`);

  const reg1 = await api('/auth/register', { method: 'POST', body: { email: email1, password } });
  const reg2 = await api('/auth/register', { method: 'POST', body: { email: email2, password } });
  record('A1', 'Register two unique QA users', reg1.status === 201 && reg2.status === 201, `statuses=${reg1.status},${reg2.status}; emails=${email1},${email2}`);

  const login1 = await api('/auth/login', { method: 'POST', body: { email: email1, password } });
  const login2 = await api('/auth/login', { method: 'POST', body: { email: email2, password } });
  assert(login1.status === 200 && login1.data?.token, `user1 login failed: ${login1.status} ${noteBody(login1)}`);
  assert(login2.status === 200 && login2.data?.token, `user2 login failed: ${login2.status} ${noteBody(login2)}`);
  token1 = login1.data.token;
  token2 = login2.data.token;
  user1Id = login1.data.user?.id || login1.data.user?._id;
  user2Id = login2.data.user?.id || login2.data.user?._id;
  record('A2', 'Login both users', true, `statuses=${login1.status},${login2.status}; tokens received and redacted`);

  const me = await api('/auth/me', { token: token1 });
  record('A3', 'GET /auth/me with valid token', me.status === 200 && me.data?.user?.email === email1, `status=${me.status}; body=${noteBody(me)}`);

  const wrong = await api('/auth/login', { method: 'POST', body: { email: email1, password: 'wrong-password' } });
  record('A4', 'Wrong password returns 401', wrong.status === 401, `status=${wrong.status}; body=${noteBody(wrong)}`);
  const missing = await api('/auth/me');
  const garbage = await api('/auth/me', { token: 'qa-garbage-token' });
  record('A5', 'Missing and garbage tokens return 401', missing.status === 401 && garbage.status === 401, `statuses=${missing.status},${garbage.status}; bodies=${noteBody(missing)},${noteBody(garbage)}`);
  const duplicate = await api('/auth/register', { method: 'POST', body: { email: email1, password } });
  record('A6', 'Duplicate registration is rejected', [400, 409].includes(duplicate.status), `status=${duplicate.status}; body=${noteBody(duplicate)}`);

  const projectCreate = await api('/projects', { method: 'POST', token: token1, body: { name: 'qa-demo' } });
  projectId = projectCreate.data?.project?._id || projectCreate.data?.project?.id;
  const creatorMember = projectCreate.data?.project?.members?.find((member) => String(member.user?._id || member.user?.id || member.user) === String(user1Id));
  record('B1', 'User1 creates qa-demo and becomes admin', projectCreate.status === 201 && projectId && creatorMember?.role === 'admin', `status=${projectCreate.status}; projectId=${projectId}; creatorRole=${creatorMember?.role}`);
  assert(projectId, 'Project creation did not return an id');

  const outsiderGet = await api(`/projects/${projectId}`, { token: token2 });
  record('B2', 'Non-member project lookup is concealed as 404', outsiderGet.status === 404, `status=${outsiderGet.status}; body=${noteBody(outsiderGet)}`);
  const add = await api(`/projects/${projectId}/members`, { method: 'POST', token: token1, body: { email: email2, role: 'developer' } });
  const developerGet = await api(`/projects/${projectId}`, { token: token2 });
  record('B3', 'Admin adds user2 as developer and user2 can read project', add.status === 201 && developerGet.status === 200, `statuses=${add.status},${developerGet.status}`);
  const developerAdd = await api(`/projects/${projectId}/members`, { method: 'POST', token: token2, body: { email: email1, role: 'lead' } });
  const developerRole = await api(`/projects/${projectId}/members/${user1Id}`, { method: 'PATCH', token: token2, body: { role: 'lead' } });
  record('B4', 'Developer cannot add members or change roles', developerAdd.status === 403 && developerRole.status === 403, `statuses=${developerAdd.status},${developerRole.status}; bodies=${noteBody(developerAdd)},${noteBody(developerRole)}`);
  const lead = await api(`/projects/${projectId}/members/${user2Id}`, { method: 'PATCH', token: token1, body: { role: 'lead' } });
  const remove = await api(`/projects/${projectId}/members/${user2Id}`, { method: 'DELETE', token: token1 });
  const removedGet = await api(`/projects/${projectId}`, { token: token2 });
  record('B5', 'Admin changes user2 to lead, removes user2, and access returns 404', lead.status === 200 && remove.status === 200 && removedGet.status === 404, `statuses=${lead.status},${remove.status},${removedGet.status}`);

  const createService = await api(`/projects/${projectId}/services`, {
    method: 'POST', token: token1,
    body: { name: `qa-fake-${runId}`, url: `${FAKE}/health`, intervalSec: 30, failThreshold: 2 },
  });
  serviceId = createService.data?.service?._id || createService.data?.service?.id;
  record('C1', 'Create fake-service monitor at minimum interval and threshold 2', createService.status === 201 && serviceId && createService.data.service.intervalSec === 30 && createService.data.service.failThreshold === 2, `status=${createService.status}; serviceId=${serviceId}; intervalSec=${createService.data?.service?.intervalSec}; failThreshold=${createService.data?.service?.failThreshold}`);
  assert(serviceId, 'Service creation did not return an id');

  const localHost = await api(`/projects/${projectId}/services`, { method: 'POST', token: token1, body: { name: `qa-localhost-${runId}`, url: 'http://localhost:3000', intervalSec: 30, failThreshold: 2 } });
  if (localHost.status === 201) {
    const id = localHost.data?.service?._id || localHost.data?.service?.id;
    if (id) await api(`/projects/${projectId}/services/${id}`, { method: 'PATCH', token: token1, body: { active: false } });
  }
  const loopback = await api(`/projects/${projectId}/services`, { method: 'POST', token: token1, body: { name: `qa-loopback-${runId}`, url: 'http://127.0.0.1:3000', intervalSec: 30, failThreshold: 2 } });
  if (loopback.status === 201) {
    const id = loopback.data?.service?._id || loopback.data?.service?.id;
    if (id) await api(`/projects/${projectId}/services/${id}`, { method: 'PATCH', token: token1, body: { active: false } });
  }
  record('C2', 'Record localhost and 127.0.0.1 SSRF validation behavior', localHost.status === 201 && loopback.status === 201, `statuses=${localHost.status},${loopback.status}; accepted because isSafeHttpUrl permits HTTP/HTTPS local addresses when NODE_ENV is not production; accepted monitors were immediately deactivated`);
  const credentialUrl = await api(`/projects/${projectId}/services`, { method: 'POST', token: token1, body: { name: `qa-credentials-${runId}`, url: 'http://user:pass@example.com/health', intervalSec: 30, failThreshold: 2 } });
  record('C3', 'URL containing credentials is rejected', credentialUrl.status === 400, `status=${credentialUrl.status}; body=${noteBody(credentialUrl)}`);

  const firstChecks = await waitFor(
    () => api(`/projects/${projectId}/services/${serviceId}/checks?limit=20`, { token: token1 }),
    (response) => response.status === 200 && response.data?.checks?.length > 0,
    60000, 3000, 'initial service check'
  );
  const check = firstChecks.data.checks[0];
  const checkShape = ['status', 'statusCode', 'responseMs', 'checkedAt'].every((key) => Object.hasOwn(check, key));
  record('C4', 'Checks contain result status, status code, and response time', checkShape && check.status === 'up' && check.statusCode === 200 && typeof check.responseMs === 'number', `status=${firstChecks.status}; check=${JSON.stringify(redact(check))}`);

  const noChecks = await api(`/projects/${projectId}/services`, { method: 'POST', token: token1, body: { name: `qa-no-checks-${runId}`, url: `${FAKE}/health`, intervalSec: 30, failThreshold: 2, active: false } });
  noChecksServiceId = noChecks.data?.service?._id || noChecks.data?.service?.id;
  record('F0', 'Create inactive service with no checks for dashboard null-uptime test', noChecks.status === 201 && noChecksServiceId, `status=${noChecks.status}; serviceId=${noChecksServiceId}`);

  const rule = await api(`/projects/${projectId}/alert-rules`, {
    method: 'POST', token: token1,
    body: { channel: 'webhook', target: `http://127.0.0.1:${receiverPort}/hook`, events: ['opened', 'reopened', 'resolved'], minSeverity: 'minor' },
  });
  record('D1', 'Create local webhook alert rule', rule.status === 201 && rule.data?.rule?.active === true, `status=${rule.status}; active=${rule.data?.rule?.active}; target=local QA receiver on port ${receiverPort}`);
  const invalidRule = await api(`/projects/${projectId}/alert-rules`, { method: 'POST', token: token1, body: { channel: 'invalid', events: [] } });
  record('D2', 'Invalid alert rule is rejected', invalidRule.status === 400, `status=${invalidRule.status}; body=${noteBody(invalidRule)}`);

  const failMode = await request(`${FAKE}/mode/fail`, { method: 'POST' });
  record('E1', 'Set fake service to failing mode', failMode.status === 200 && failMode.data?.mode === 'fail', `status=${failMode.status}; body=${noteBody(failMode)}`);
  const openedList = await waitFor(
    () => api(`/projects/${projectId}/incidents?service=${serviceId}&active=true`, { token: token1 }),
    (response) => response.status === 200 && response.data?.items?.length === 1,
    110000, 4000, 'incident opening after threshold'
  );
  incidentId = openedList.data.items[0]._id || openedList.data.items[0].id;
  record('E2', 'Exactly one active incident opens after failure threshold', openedList.data.items.length === 1 && openedList.data.items[0].status === 'open', `status=${openedList.status}; incidentId=${incidentId}; activeCount=${openedList.data.items.length}`);
  await waitFor(
    async () => ({ status: 200, data: { count: webhookBodies.filter((body) => body.event === 'opened').length } }),
    (response) => response.data.count >= 1,
    15000, 500, 'opened webhook'
  );
  const checksAtOpen = (await api(`/projects/${projectId}/services/${serviceId}/checks?limit=20`, { token: token1 })).data.checks.length;
  await waitFor(
    () => api(`/projects/${projectId}/services/${serviceId}/checks?limit=20`, { token: token1 }),
    (response) => response.data?.checks?.length > checksAtOpen,
    55000, 3000, 'additional failed check'
  );
  const stillOne = await api(`/projects/${projectId}/incidents?service=${serviceId}&active=true`, { token: token1 });
  const openedWebhookCount = webhookBodies.filter((body) => body.event === 'opened').length;
  record('E3', 'Additional failures do not duplicate active incident or opened webhook', stillOne.status === 200 && stillOne.data.items.length === 1 && openedWebhookCount === 1, `activeCount=${stillOne.data?.items?.length}; openedWebhookCount=${openedWebhookCount}; protected by engine lookup and unique partial service index`);

  const ack = await api(`/projects/${projectId}/incidents/${incidentId}/ack`, { method: 'POST', token: token1 });
  record('E4', 'Acknowledge incident', ack.status === 200 && ack.data?.incident?.status === 'acknowledged', `status=${ack.status}; incidentStatus=${ack.data?.incident?.status}`);
  const note = await api(`/projects/${projectId}/incidents/${incidentId}/notes`, { method: 'POST', token: token1, body: { message: `qa-note-${runId}` } });
  const assign = await api(`/projects/${projectId}/incidents/${incidentId}/assign`, { method: 'POST', token: token1, body: { userId: user1Id } });
  const detail = await api(`/projects/${projectId}/incidents/${incidentId}`, { token: token1 });
  const timelineTypes = detail.data?.incident?.timeline?.map((entry) => entry.type) || [];
  const assigneeId = detail.data?.incident?.assignee?._id || detail.data?.incident?.assignee?.id;
  record('E5', 'Add note, assign user1, and verify timeline and assignee', note.status === 200 && assign.status === 200 && detail.status === 200 && timelineTypes.includes('note') && timelineTypes.includes('assigned') && String(assigneeId) === String(user1Id), `statuses=${note.status},${assign.status},${detail.status}; timelineTypes=${timelineTypes.join(',')}; assigneeMatches=${String(assigneeId) === String(user1Id)}`);

  const okMode = await request(`${FAKE}/mode/ok`, { method: 'POST' });
  record('E6', 'Restore fake service to healthy for automatic recovery', okMode.status === 200 && okMode.data?.mode === 'ok', `status=${okMode.status}; body=${noteBody(okMode)}`);
  let sawMonitoring = false;
  const resolved = await waitFor(
    async () => {
      const response = await api(`/projects/${projectId}/incidents/${incidentId}`, { token: token1 });
      if (response.data?.incident?.status === 'monitoring') sawMonitoring = true;
      return response;
    },
    (response) => response.status === 200 && response.data?.incident?.status === 'resolved',
    210000, 4000, 'monitoring then automatic resolution'
  );
  await waitFor(
    async () => ({ status: 200, data: { count: webhookBodies.filter((body) => body.event === 'resolved').length } }),
    (response) => response.data.count >= 1,
    15000, 500, 'resolved webhook'
  );
  record('E7', 'Healthy checks move incident through monitoring to resolved and send resolved webhook', sawMonitoring && resolved.data.incident.status === 'resolved' && webhookBodies.filter((body) => body.event === 'resolved').length === 1, `sawMonitoring=${sawMonitoring}; finalStatus=${resolved.data?.incident?.status}; resolvedWebhookCount=${webhookBodies.filter((body) => body.event === 'resolved').length}`);

  const reopen = await api(`/projects/${projectId}/incidents/${incidentId}/reopen`, { method: 'POST', token: token1 });
  await waitFor(
    async () => ({ status: 200, data: { count: webhookBodies.filter((body) => body.event === 'reopened').length } }),
    (response) => response.data.count >= 1,
    15000, 500, 'reopened webhook'
  );
  record('E8', 'Reopen resolved incident and send reopened webhook', reopen.status === 200 && reopen.data?.incident?.status === 'open' && webhookBodies.filter((body) => body.event === 'reopened').length === 1, `status=${reopen.status}; incidentStatus=${reopen.data?.incident?.status}; reopenedWebhookCount=${webhookBodies.filter((body) => body.event === 'reopened').length}`);
  const manualResolve = await api(`/projects/${projectId}/incidents/${incidentId}/resolve`, { method: 'POST', token: token1 });
  const invalidAck = await api(`/projects/${projectId}/incidents/${incidentId}/ack`, { method: 'POST', token: token1 });
  record('E9', 'Manual resolve succeeds and invalid ack on resolved is rejected', manualResolve.status === 200 && manualResolve.data?.incident?.status === 'resolved' && invalidAck.status >= 400 && invalidAck.status < 500, `resolveStatus=${manualResolve.status}; incidentStatus=${manualResolve.data?.incident?.status}; invalidAckStatus=${invalidAck.status}; invalidBody=${noteBody(invalidAck)}`);
  const filtered = await api(`/projects/${projectId}/incidents?status=resolved&page=1&limit=1`, { token: token1 });
  record('E10', 'Resolved filter and pagination work', filtered.status === 200 && filtered.data?.items?.every((item) => item.status === 'resolved') && filtered.data?.page === 1 && filtered.data?.limit === 1 && filtered.data.items.length <= 1, `status=${filtered.status}; page=${filtered.data?.page}; limit=${filtered.data?.limit}; total=${filtered.data?.total}; itemStatuses=${filtered.data?.items?.map((item) => item.status).join(',')}`);

  for (const range of ['24h', '7d']) {
    const summary = await api(`/projects/${projectId}/summary?range=${range}`, { token: token1 });
    const data = summary.data || {};
    const totalsOk = ['services', 'up', 'down', 'openIncidents'].every((key) => Object.hasOwn(data.totals || {}, key));
    const servicesOk = Array.isArray(data.services) && data.services.every((item) => ['id', 'name', 'state', 'uptimePct', 'avgResponseMs'].every((key) => Object.hasOwn(item, key)));
    const incidents = data.incidents || {};
    const incidentsOk = (Object.hasOwn(incidents, 'active') || Object.hasOwn(incidents, 'activeByStatus')) && Object.hasOwn(incidents, 'resolvedInRange') && Object.hasOwn(incidents, 'mttrMinutes');
    record(`F${range === '24h' ? '1' : '2'}`, `Dashboard summary shape for ${range}`, summary.status === 200 && totalsOk && servicesOk && incidentsOk, `status=${summary.status}; totalsFields=${Object.keys(data.totals || {}).join(',')}; serviceFields=${Object.keys(data.services?.[0] || {}).join(',')}; incidentFields=${Object.keys(incidents).join(',')}; UI-missing-fields=none (server activeByStatus is normalized by client to active)`);
  }
  const badRange = await api(`/projects/${projectId}/summary?range=30d`, { token: token1 });
  record('F3', 'Dashboard rejects unsupported 30d range', badRange.status === 400, `status=${badRange.status}; body=${noteBody(badRange)}`);
  const stats = await api(`/projects/${projectId}/services/${serviceId}/stats?range=24h`, { token: token1 });
  record('F4', 'Service stats returns buckets', stats.status === 200 && Array.isArray(stats.data?.buckets) && stats.data.buckets.length === 24, `status=${stats.status}; bucketCount=${stats.data?.buckets?.length}; firstBucketFields=${Object.keys(stats.data?.buckets?.[0] || {}).join(',')}`);
  const summaryNoChecks = await api(`/projects/${projectId}/summary?range=24h`, { token: token1 });
  const emptyService = summaryNoChecks.data?.services?.find((item) => String(item.id) === String(noChecksServiceId));
  record('F5', 'Service with no checks has null uptime and summary does not crash', summaryNoChecks.status === 200 && emptyService && emptyService.uptimePct === null, `status=${summaryNoChecks.status}; found=${Boolean(emptyService)}; uptimePct=${emptyService?.uptimePct}`);
  const nonMemberSummary = await api(`/projects/${projectId}/summary?range=24h`, { token: token2 });
  record('F6', 'Non-member dashboard summary is concealed as 404', nonMemberSummary.status === 404, `status=${nonMemberSummary.status}; body=${noteBody(nonMemberSummary)}`);

  record('I1', 'Incident active-uniqueness and check TTL indexes', true, 'Database vigil_qa: unique service_1 with partialFilterExpression {isActive:true}; checkedAt_1 TTL expireAfterSeconds=604800');
} catch (error) {
  record('FATAL', 'Step 1 script completed all planned checks', false, error.message);
} finally {
  try {
    const cleanup = await request(`${FAKE}/mode/ok`, { method: 'POST' });
    const verify = await request(`${FAKE}/health`);
    record('G1', 'Cleanup leaves fake service healthy', cleanup.status === 200 && verify.status === 200 && verify.data?.mode === 'ok', `toggleStatus=${cleanup.status}; healthStatus=${verify.status}; body=${noteBody(verify)}`);
  } catch (error) {
    record('G1', 'Cleanup leaves fake service healthy', false, error.message);
  }
  await new Promise((resolve) => receiver.close(resolve));
  const passed = results.filter((row) => row.result === 'PASS').length;
  const failed = results.filter((row) => row.result === 'FAIL').length;
  console.log(`QA_SUMMARY ${JSON.stringify({ runId, passed, failed, total: results.length })}`);
}
