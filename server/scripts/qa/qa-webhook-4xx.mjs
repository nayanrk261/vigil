import http from 'node:http';
import { API, FAKE } from './config.mjs';

const runId = Date.now().toString();
const email = `qa-webhook-4xx+${runId}@example.com`;
const password = `Qa-webhook-${runId}!`;
let requestCount = 0;

async function request(url, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = response.status === 204 ? '' : await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: response.status, data };
}

function api(path, options) {
  return request(`${API}${path}`, options);
}

async function waitFor(read, accept, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    last = await read();
    if (accept(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  throw new Error(`Timed out; last status ${last?.status}`);
}

const receiver = http.createServer((_incoming, response) => {
  requestCount += 1;
  response.statusCode = 400;
  response.end('qa-rejected');
});
await new Promise((resolve, reject) => {
  receiver.once('error', reject);
  receiver.listen(0, '127.0.0.1', resolve);
});

let incidentId;
try {
  await request(`${FAKE}/mode/ok`, { method: 'POST' });
  const registration = await api('/auth/register', { method: 'POST', body: { email, password } });
  if (registration.status !== 201 || !registration.data?.token) {
    throw new Error(`registration status ${registration.status}`);
  }
  const token = registration.data.token;
  const projectResponse = await api('/projects', {
    method: 'POST', token, body: { name: `qa-webhook-4xx-${runId}` },
  });
  const projectId = projectResponse.data?.project?._id || projectResponse.data?.project?.id;
  if (!projectId) throw new Error(`project status ${projectResponse.status}`);
  const serviceResponse = await api(`/projects/${projectId}/services`, {
    method: 'POST',
    token,
    body: {
      name: `qa-webhook-4xx-${runId}`,
      url: `${FAKE}/health`,
      intervalSec: 30,
      failThreshold: 1,
    },
  });
  if (serviceResponse.status !== 201) throw new Error(`service status ${serviceResponse.status}`);
  const rule = await api(`/projects/${projectId}/alert-rules`, {
    method: 'POST',
    token,
    body: {
      channel: 'webhook',
      target: `http://127.0.0.1:${receiver.address().port}/reject`,
      events: ['opened'],
      minSeverity: 'minor',
    },
  });
  if (rule.status !== 201) throw new Error(`rule status ${rule.status}`);

  await request(`${FAKE}/mode/fail`, { method: 'POST' });
  const incidents = await waitFor(
    () => api(`/projects/${projectId}/incidents?active=true`, { token }),
    (response) => response.status === 200 && response.data?.items?.length === 1
  );
  incidentId = incidents.data.items[0]._id || incidents.data.items[0].id;
  await waitFor(
    async () => ({ status: 200, data: { count: requestCount } }),
    (response) => response.data.count === 1,
    15000
  );
  await new Promise((resolve) => setTimeout(resolve, 4500));
  const resolved = await api(`/projects/${projectId}/incidents/${incidentId}/resolve`, {
    method: 'POST', token, body: {},
  });
  console.log(`QA4XX_RESULT ${JSON.stringify({
    result: resolved.status === 200 && requestCount === 1 ? 'PASS' : 'FAIL',
    resolveStatus: resolved.status,
    requestCount,
    incidentId,
  })}`);
} catch (error) {
  console.log(`QA4XX_RESULT ${JSON.stringify({ result: 'FAIL', error: error.message, requestCount, incidentId })}`);
} finally {
  await request(`${FAKE}/mode/ok`, { method: 'POST' }).catch(() => {});
  await new Promise((resolve) => receiver.close(resolve));
}
