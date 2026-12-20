const {
  addMemberSchema,
  changeRoleSchema,
  createProjectSchema,
  updateProjectSchema,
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

  it('accepts and normalizes GitHub repository URLs', () => {
    expect(createProjectSchema.parse({
      name: 'Vigil',
      repoUrl: 'https://GITHUB.com/Owner/Repo.git/',
    }).repoUrl).toBe('https://github.com/Owner/Repo');
    expect(updateProjectSchema.parse({ repoUrl: '' }).repoUrl).toBeNull();
    expect(updateProjectSchema.parse({ repoUrl: null }).repoUrl).toBeNull();
  });

  it.each([
    'http://github.com/owner/repo',
    'https://gitlab.com/owner/repo',
    'https://github.com.evil.com/owner/repo',
    'javascript:alert(1)',
    'https://user:pass@github.com/owner/repo',
    'https://github.com/owner/repo/extra',
    `https://github.com/owner/${'r'.repeat(190)}`,
  ])('rejects invalid repository URL %s', (repoUrl) => {
    expect(updateProjectSchema.safeParse({ repoUrl }).success).toBe(false);
  });
});
