const { z } = require('zod');

const projectRoleSchema = z.enum(['admin', 'developer', 'lead']);

const repoUrlSchema = z
  .union([z.string().trim().max(200), z.null()])
  .transform((value, context) => {
    if (value === null || value === '') return null;

    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      context.addIssue({ code: 'custom', message: 'Repository URL must be a GitHub HTTPS URL' });
      return z.NEVER;
    }

    if (
      parsed.protocol !== 'https:'
      || parsed.host.toLowerCase() !== 'github.com'
      || parsed.username
      || parsed.password
      || parsed.search
      || parsed.hash
    ) {
      context.addIssue({ code: 'custom', message: 'Repository URL must be a GitHub HTTPS URL' });
      return z.NEVER;
    }

    let path = parsed.pathname.replace(/\/$/, '').replace(/\.git$/i, '');
    const match = path.match(/^\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/);
    if (!match) {
      context.addIssue({ code: 'custom', message: 'Repository URL must use /owner/repo' });
      return z.NEVER;
    }

    path = `/${match[1]}/${match[2]}`;
    return `https://github.com${path}`;
  });

const createProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(2000).optional(),
    repoUrl: repoUrlSchema.optional(),
  })
  .strict();

const updateProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(2000).optional(),
    repoUrl: repoUrlSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: 'At least one field is required' });

const addMemberSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    role: projectRoleSchema,
  })
  .strict();

const changeRoleSchema = z
  .object({
    role: projectRoleSchema,
  })
  .strict();

module.exports = {
  addMemberSchema,
  changeRoleSchema,
  createProjectSchema,
  updateProjectSchema,
};
