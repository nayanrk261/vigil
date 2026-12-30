jest.mock('../src/modules/services/service.model', () => ({
  exists: jest.fn(),
  insertMany: jest.fn(),
  find: jest.fn(),
  deleteMany: jest.fn(),
}));
jest.mock('../src/modules/checks/check.model', () => ({
  insertMany: jest.fn(),
  deleteMany: jest.fn(),
}));
jest.mock('../src/modules/incidents/incident.model', () => ({
  insertMany: jest.fn(),
  deleteMany: jest.fn(),
}));

const Check = require('../src/modules/checks/check.model');
const Incident = require('../src/modules/incidents/incident.model');
const Service = require('../src/modules/services/service.model');
const demoDataService = require('../src/modules/projects/demo-data.service');

describe('demo data service', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rejects loading demo data when the project already has services', async () => {
    Service.exists.mockResolvedValue({ _id: 'existing-service' });

    await expect(demoDataService.createDemoData('project-id', 'admin-id'))
      .rejects.toMatchObject({ statusCode: 409, message: 'Project already has services' });
    expect(Service.insertMany).not.toHaveBeenCalled();
  });

  it('deletes only checks and incidents belonging to demo services', async () => {
    Service.find.mockResolvedValue([{ _id: 'demo-1' }, { _id: 'demo-2' }]);
    Check.deleteMany.mockResolvedValue({ deletedCount: 672 });
    Incident.deleteMany.mockResolvedValue({ deletedCount: 4 });
    Service.deleteMany.mockResolvedValue({ deletedCount: 2 });

    await expect(demoDataService.deleteDemoData('project-id')).resolves.toEqual({
      servicesRemoved: 2,
      checksRemoved: 672,
      incidentsRemoved: 4,
    });
    expect(Check.deleteMany).toHaveBeenCalledWith({ service: { $in: ['demo-1', 'demo-2'] } });
    expect(Incident.deleteMany).toHaveBeenCalledWith({
      project: 'project-id',
      service: { $in: ['demo-1', 'demo-2'] },
    });
    expect(Service.deleteMany).toHaveBeenCalledWith({
      _id: { $in: ['demo-1', 'demo-2'] },
      demo: true,
    });
  });
});
