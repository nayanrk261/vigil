const { z } = require('zod');
const AppError = require('../../utils/AppError');

const dashboardQuerySchema = z.object({
  range: z.enum(['24h', '7d']).default('24h'),
});

function validateDashboardQuery(query) {
  const result = dashboardQuerySchema.safeParse(query);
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
  dashboardQuerySchema,
  validateDashboardQuery,
};
