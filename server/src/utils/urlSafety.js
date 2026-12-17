const dns = require('node:dns/promises');
const net = require('node:net');

function isBlockedAddress(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');

  if (host === 'localhost' || host.endsWith('.localhost')) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const [first, second] = host.split('.').map(Number);
    return (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      (first >= 224 && first <= 239) ||
      first >= 240
    );
  }

  if (ipVersion === 6) {
    return (
      host === '::' ||
      host === '::1' ||
      host.startsWith('::ffff:') ||
      /^[fF][fF]/.test(host) ||
      /^[fF][c-dC-D]/.test(host) ||
      /^[fF][eE][89aAbB]/.test(host)
    );
  }

  return false;
}

function isSafeHttpUrl(value) {
  let parsedUrl;
  try {
    parsedUrl = new URL(value);
  } catch (_error) {
    return false;
  }

  if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
    return false;
  }

  if (parsedUrl.username || parsedUrl.password) {
    return false;
  }

  return process.env.NODE_ENV !== 'production' || !isBlockedAddress(parsedUrl.hostname);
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

module.exports = {
  isBlockedAddress,
  isSafeHttpUrl,
  resolvePublicTarget,
};
