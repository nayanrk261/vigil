const axios = require('axios');
const { isSafeHttpUrl, resolvePublicTarget } = require('../../../utils/urlSafety');

function formatError(error) {
  return error.code || error.message || 'Webhook request failed';
}

function pause(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function sendWebhook(url, payload) {
  const attempts = [];
  if (!isSafeHttpUrl(url)) {
    return [{ status: 'failed', error: 'Invalid or blocked webhook URL' }];
  }

  let lookup;
  if (process.env.NODE_ENV === 'production') {
    try {
      lookup = await resolvePublicTarget(url, 5000);
    } catch (error) {
      return [{ status: 'failed', error: formatError(error) }];
    }
  }

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      await axios.post(url, payload, {
        timeout: 5000,
        maxRedirects: 0,
        proxy: false,
        ...(lookup ? { lookup } : {}),
      });
      attempts.push({ status: 'sent', error: null });
      break;
    } catch (error) {
      attempts.push({ status: 'failed', error: formatError(error) });
      if (attempt < 3) {
        await pause(attempt * 100);
      }
    }
  }

  return attempts;
}

module.exports = {
  sendWebhook,
};
