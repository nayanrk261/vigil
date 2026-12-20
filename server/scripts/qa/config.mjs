const configuredApi = process.env.QA_API_URL || 'http://localhost:3000/api/v1';
const parsedApi = new URL(configuredApi);
const localHosts = new Set(['localhost', '127.0.0.1', '::1']);

if (!localHosts.has(parsedApi.hostname) && process.env.QA_CONFIRM !== 'yes') {
  throw new Error(
    `Refusing to run QA against non-local host ${parsedApi.hostname}. Set QA_CONFIRM=yes only after verifying it is a development or test environment.`
  );
}

export const API = configuredApi.replace(/\/$/, '');
export const FAKE = (process.env.QA_FAKE_URL || 'http://localhost:4000').replace(/\/$/, '');
