const {
  addMemberSchema,
  changeRoleSchema,
  createProjectSchema,
} = require('../src/modules/projects/project.validation');

describe('project validation', () => {
  it('trims and validates project creation data', () => {
    expect(createProjectSchema.parse({ name: '  Vigil  ' })).toEqual({ name: 'Vigil' });
    expect(createProjectSchema.safeParse({ name: ' '.repeat(2) }).success).toBe(false);
    expect(createProjectSchema.safeParse({ name: 'x'.repeat(81) }).success).toBe(false);
  });

  it('normalizes member emails and accepts only project roles', () => {
    expect(addMemberSchema.parse({ email: ' B@EXAMPLE.COM ', role: 'developer' })).toEqual({
      email: 'b@example.com',
      role: 'developer',
    });
    expect(addMemberSchema.safeParse({ email: 'b@example.com', role: 'owner' }).success).toBe(
      false
    );
    expect(changeRoleSchema.safeParse({ role: 'owner' }).success).toBe(false);
  });
});
