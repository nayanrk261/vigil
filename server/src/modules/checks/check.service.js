const axios = require('axios');
const dns = require('node:dns/promises');
const AppError = require('../../utils/AppError');
const { isBlockedAddress } = require('../../utils/urlSafety');
const Check = require('./check.model');
const Service = require('../services/service.model');
const serviceService = require('../services/service.service');
const { isSafeHttpUrl } = require('../services/service.validation');
const { evaluate } = require('../incidents/incident.engine');

function errorReason(error) {
  if (!error || (typeof error !== 'object' && typeof error !== 'function')) {
    return String(error || 'Request failed');
  }

  if (
    error.code === 'ECONNABORTED' ||
    error.code === 'ETIMEDOUT' ||
    /timeout/i.test(error.message || '')
  ) {
    return 'timeout';
  }

  return error.code || error.message || 'Request failed';
}

function createPinnedLookup(records) {
  return (_hostname, options, callback) => {
    if (typeof options === 'function') {
      callback = options;
      options = {};
    }

    const matchingRecords = options?.family
      ? records.filter((record) => record.family === options.family)
      : records;
    if (matchingRecords.length === 0) {
      const error = new Error('No resolved address for requested IP family');
      error.code = 'ENOTFOUND';
      callback(error);
      return;
    }

    if (options?.all) {
      callback(null, matchingRecords);
    } else {
      callback(null, matchingRecords[0].address, matchingRecords[0].family);
    }
  };
}

async function resolvePublicTarget(url, timeoutMs) {
  const parsedUrl = new URL(url);
  const hostname = parsedUrl.hostname.replace(/^\[|\]$/g, '');
  let timeout;
  const records = await Promise.race([
    dns.lookup(hostname, { all: true, verbatim: true }),
    new Promise((_, reject) => {
      timeout = setTimeout(() => {
        const error = new Error('DNS lookup timeout');
        error.code = 'ETIMEDOUT';
        reject(error);
      }, timeoutMs);
      timeout.unref?.();
    }),
  ]).finally(() => clearTimeout(timeout));

  if (records.length === 0 || records.some(({ address }) => isBlockedAddress(address))) {
    throw new Error('Blocked target address');
  }

  return createPinnedLookup(records);
}

async function updateServiceForResult(service, status, checkedAt) {
  const serviceId = service._id;

  if (status === 'up') {
    return Service.findOneAndUpdate(
      { _id: serviceId },
      {
        $set: {
          lastCheckedAt: checkedAt,
          state: 'up',
          consecutiveFailures: 0,
        },
        $inc: { consecutiveSuccesses: 1 },
      },
      { returnDocument: 'after' }
    );
  }

  return Service.findOneAndUpdate(
    { _id: serviceId },
    [
      {
        $set: {
          lastCheckedAt: checkedAt,
          consecutiveSuccesses: 0,
          consecutiveFailures: {
            $add: [{ $ifNull: ['$consecutiveFailures', 0] }, 1],
          },
          state: {
            $cond: [
              {
                $gte: [
                  { $add: [{ $ifNull: ['$consecutiveFailures', 0] }, 1] },
                  { $ifNull: ['$failThreshold', 3] },
                ],
              },
              'down',
              '$state',
            ],
          },
        },
      },
    ],
    { returnDocument: 'after', updatePipeline: true }
  );
}

async function runCheck(service) {
  const checkedAt = new Date();
  const startedAt = Date.now();
  let status = 'down';
  let statusCode = null;
  let responseMs = 0;
  let error = null;

  try {
    if (!service || !isSafeHttpUrl(service.url)) {
      throw new Error('Invalid or blocked URL');
    }

    const requestOptions = {
      method: service.method,
      url: service.url,
      timeout: service.timeoutMs,
      validateStatus: () => true,
      maxRedirects: 0,
      proxy: false,
    };
    if (process.env.NODE_ENV === 'production') {
      requestOptions.lookup = await resolvePublicTarget(service.url, service.timeoutMs);
    }

    const response = await axios.request(requestOptions);
    responseMs = Date.now() - startedAt;
    statusCode = response.status;
    if (statusCode === service.expectedStatus) {
      status = 'up';
    } else {
      error = `Unexpected status code: ${statusCode}`;
    }
  } catch (requestError) {
    responseMs = Date.now() - startedAt;
    error = errorReason(requestError);
  }

  const checkData = {
    service: service?._id,
    status,
    statusCode,
    responseMs,
    error,
    checkedAt,
  };

  let check = checkData;
  try {
    check = await Check.create(checkData);
  } catch (persistenceError) {
    console.error(`Failed to store service check: ${persistenceError.message}`);
  }

  let updated;
  try {
    updated = await updateServiceForResult(service, status, checkedAt);
  } catch (persistenceError) {
    console.error(`Failed to update service after check: ${persistenceError.message}`);
  }

  try {
    if (updated && check?._id) {
      await evaluate(updated, check);
    }
  } catch (incidentError) {
    console.error(`Failed to evaluate incident after check: ${incidentError.message}`);
  }

  return check;
}

function parseHistoryDate(value, field) {
  if (value === undefined) {
    return undefined;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(`Invalid ${field} date`, 400);
  }
  return date;
}

async function listChecks(projectId, serviceId, query = {}) {
  const service = await serviceService.getService(projectId, serviceId);
  const from = parseHistoryDate(query.from, 'from');
  const to = parseHistoryDate(query.to, 'to');
  const requestedLimit = query.limit === undefined ? 100 : Number(query.limit);

  if (!Number.isInteger(requestedLimit) || requestedLimit < 1) {
    throw new AppError('Limit must be a positive integer', 400);
  }
  if (from && to && from > to) {
    throw new AppError('from must be earlier than or equal to to', 400);
  }

  const checkedAt = {};
  if (from) checkedAt.$gte = from;
  if (to) checkedAt.$lte = to;

  const filter = { service: service._id };
  if (Object.keys(checkedAt).length > 0) {
    filter.checkedAt = checkedAt;
  }

  return Check.find(filter)
    .sort({ checkedAt: -1 })
    .limit(Math.min(requestedLimit, 500));
}

module.exports = {
  listChecks,
  runCheck,
};
