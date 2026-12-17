const crypto = require('node:crypto');
const axios = require('axios');
const { isSafeHttpUrl, resolvePublicTarget } = require('../../../utils/urlSafety');

function formatError(error, statusCode) {
  if (statusCode) {
    return `HTTP ${statusCode}`;
  }
  return error.code || error.message || 'Webhook request failed';
}

function pause(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function shouldRetry(error, statusCode) {
  if (!error && statusCode) {
    return statusCode === 429 || statusCode >= 500;
  }
  if (error) {
    return (
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT' ||
      ['ECONNREFUSED', 'ECONNRESET', 'EAI_AGAIN', 'ENOTFOUND', 'UND_ERR_CONNECT_TIMEOUT'].includes(error.code)
    );
  }
  return false;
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

  const headers = {};
  if (process.env.ALERT_HMAC_SECRET) {
    const signature = crypto
      .createHmac('sha256', process.env.ALERT_HMAC_SECRET)
      .update(JSON.stringify(payload))
      .digest('hex');
    headers['X-Vigil-Signature'] = `sha256=${signature}`;
  }

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    let statusCode = null;
    try {
      const response = await axios.post(url, payload, {
        timeout: 5000,
        maxRedirects: 0,
        proxy: false,
        validateStatus: () => true,
        headers,
        ...(lookup ? { lookup } : {}),
      });
      statusCode = response.status;
      if (statusCode >= 200 && statusCode < 300) {
        attempts.push({ status: 'sent', error: null });
        break;
      }

      attempts.push({ status: 'failed', error: `HTTP ${statusCode}` });
      if (!shouldRetry(null, statusCode) || attempt === 3) {
        break;
      }
      await pause(attempt === 1 ? 1000 : 3000);
    } catch (error) {
      attempts.push({ status: 'failed', error: formatError(error) });
      if (!shouldRetry(error, statusCode) || attempt === 3) {
        break;
      }
      await pause(attempt === 1 ? 1000 : 3000);
    }
  }

  return attempts;
}

module.exports = {
  sendWebhook,
};
