const { z } = require('zod');

const projectRoleSchema = z.enum(['admin', 'developer', 'lead']);

const createProjectSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(2000).optional(),
  })
  .strict();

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
};