const { z } = require('zod');
const { isSafeHttpUrl } = require('../../utils/urlSafety');
const AppError = require('../../utils/AppError');

const severitySchema = z.enum(['minor', 'major', 'critical']);
const eventSchema = z.enum(['opened', 'reopened', 'resolved']);
const createAlertRuleSchema = z
  .object({
    channel: z.enum(['email', 'webhook']),
    target: z.string().trim().min(1).max(2048).optional(),
    minSeverity: severitySchema.default('minor'),
    events: z.array(eventSchema).min(1).max(3).default(['opened', 'reopened', 'resolved']),
  })
  .strict()
  .superRefine((data, context) => {
    if (new Set(data.events).size !== data.events.length) {
      context.addIssue({ code: 'custom', path: ['events'], message: 'Events must be unique' });
    }

    if (data.channel === 'email') {
      if (data.target && !z.email().safeParse(data.target).success) {
        context.addIssue({ code: 'custom', path: ['target'], message: 'Target must be a valid email address' });
      }
      return;
    }

    if (!data.target) {
      context.addIssue({ code: 'custom', path: ['target'], message: 'Webhook URL is required' });
    } else if (!z.string().url().safeParse(data.target).success || !isSafeHttpUrl(data.target)) {
      context.addIssue({ code: 'custom', path: ['target'], message: 'Webhook URL must be a safe HTTP or HTTPS URL' });
    }
  });

const updateAlertRuleSchema = z
  .object({
    active: z.boolean().optional(),
    minSeverity: severitySchema.optional(),
    events: z.array(eventSchema).min(1).max(3).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one editable field is required',
  })
  .refine((data) => !data.events || new Set(data.events).size === data.events.length, {
    path: ['events'],
    message: 'Events must be unique',
  });

const alertRuleParamsSchema = z.object({
  projectId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid project id'),
  ruleId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid alert rule id').optional(),
});

function validateAlertRuleParams(request, _response, next) {
  const result = alertRuleParamsSchema.safeParse(request.params);
  if (!result.success) {
    const details = result.error.issues.map(({ path, message }) => ({
      path: path.join('.'),
      message,
    }));
    return next(new AppError('Request validation failed', 400, details));
  }
  return next();
}

module.exports = {
  alertRuleParamsSchema,
  createAlertRuleSchema,
  updateAlertRuleSchema,
  validateAlertRuleParams,
};
