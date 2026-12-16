const { z } = require('zod');
const { isBlockedAddress } = require('../../utils/urlSafety');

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

const serviceUrlSchema = z.string().max(2048).url().refine(isSafeHttpUrl, {
  message: 'URL must use HTTP or HTTPS and must not target a local or private address in production',
});
const methodSchema = z.enum(['GET', 'HEAD']);
const expectedStatusSchema = z.number().int().min(100).max(599);
const intervalSecSchema = z.number().int().min(30).max(86400);
const timeoutMsSchema = z.number().int().min(1).max(30000);
const failThresholdSchema = z.number().int().min(1).max(10);

const serviceFields = z.object({
  name: z.string().trim().min(1).max(80),
  url: serviceUrlSchema,
  method: methodSchema,
  expectedStatus: expectedStatusSchema,
  intervalSec: intervalSecSchema,
  timeoutMs: timeoutMsSchema,
  failThreshold: failThresholdSchema,
  active: z.boolean(),
});

const createServiceSchema = serviceFields
  .extend({
    method: methodSchema.default('GET'),
    expectedStatus: expectedStatusSchema.default(200),
    intervalSec: intervalSecSchema.default(60),
    timeoutMs: timeoutMsSchema.default(5000),
    failThreshold: failThresholdSchema.default(3),
    active: z.boolean().default(true),
  });

const updateServiceSchema = serviceFields.partial().refine((data) => Object.keys(data).length > 0, {
  message: 'At least one editable field is required',
});

module.exports = {
  createServiceSchema,
  isSafeHttpUrl,
  updateServiceSchema,
};
