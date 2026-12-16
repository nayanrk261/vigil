const { z } = require('zod');
const AppError = require('../../utils/AppError');

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid object id');
const emptyBodySchema = z.object({}).strict().default({});
const assignIncidentSchema = z.object({ userId: objectIdSchema }).strict();
const incidentNoteSchema = z.object({ message: z.string().trim().min(1).max(1000) }).strict();
const incidentListQuerySchema = z.object({
  status: z.enum(['open', 'acknowledged', 'monitoring', 'resolved']).optional(),
  active: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
  service: objectIdSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const incidentParamsSchema = z.object({
  projectId: objectIdSchema,
  incidentId: objectIdSchema.optional(),
});

function validateIncidentParams(request, _response, next) {
  const result = incidentParamsSchema.safeParse(request.params);
  if (!result.success) {
    const details = result.error.issues.map(({ path, message }) => ({
      path: path.join('.'),
      message,
    }));
    return next(new AppError('Request validation failed', 400, details));
  }
  return next();
}

function parseIncidentListQuery(query) {
  const result = incidentListQuerySchema.safeParse(query);
  if (!result.success) {
    const details = result.error.issues.map(({ path, message }) => ({
      path: path.join('.'),
      message,
    }));
    throw new AppError('Request validation failed', 400, details);
  }
  return result.data;
}

module.exports = {
  assignIncidentSchema,
  emptyBodySchema,
  incidentListQuerySchema,
  incidentNoteSchema,
  objectIdSchema,
  parseIncidentListQuery,
  validateIncidentParams,
};
