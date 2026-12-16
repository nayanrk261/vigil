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
      createdBy: 'attacker-id',
      members: [{ user: 'attacker-id', role: 'admin' }],
      futureModelField: 'client-controlled',
    });

    expect(Project.create).toHaveBeenCalledWith({
      name: 'Vigil',
      description: 'Project description',
      createdBy: user._id,
      members: [{ user: user._id, role: 'admin' }],
    });
  });
});
