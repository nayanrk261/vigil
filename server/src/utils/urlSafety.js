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

module.exports = {
  isBlockedAddress,
};
