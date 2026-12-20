jest.mock('../src/modules/projects/project.model', () => ({
  create: jest.fn(),
}));

const Project = require('../src/modules/projects/project.model');
const projectService = require('../src/modules/projects/project.service');

describe('project service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('passes only the allowed project fields to Project.create', async () => {
    const user = { _id: 'creator-id' };
    Project.create.mockResolvedValue({ _id: 'project-id' });

    await projectService.createProject(user, {
      name: 'Vigil',
      description: 'Project description',
      repoUrl: 'https://github.com/VigilHQ/vigil',
      createdBy: 'attacker-id',
      members: [{ user: 'attacker-id', role: 'admin' }],
      futureModelField: 'client-controlled',
    });

    expect(Project.create).toHaveBeenCalledWith({
      name: 'Vigil',
      description: 'Project description',
      repoUrl: 'https://github.com/VigilHQ/vigil',
      createdBy: user._id,
      members: [{ user: user._id, role: 'admin' }],
    });
  });

  it('updates allowed fields and clears repoUrl with null', async () => {
    const project = {
      name: 'Vigil',
      description: 'Old',
      repoUrl: 'https://github.com/VigilHQ/vigil',
      save: jest.fn().mockResolvedValue(undefined),
    };

    const result = await projectService.updateProject(project, {
      description: 'New',
      repoUrl: null,
    });

    expect(result).toBe(project);
    expect(project).toMatchObject({ name: 'Vigil', description: 'New', repoUrl: null });
    expect(project.save).toHaveBeenCalledTimes(1);
  });
});
