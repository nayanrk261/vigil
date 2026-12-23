const express = require('express');
const requireAuth = require('../../middleware/auth');
const loadProject = require('../../middleware/loadProject');
const requireRole = require('../../middleware/requireRole');
const validate = require('../../middleware/validate');
const asyncHandler = require('../../utils/asyncHandler');
const alertRoutes = require('../alerts/alert.routes');
const incidentRoutes = require('../incidents/incident.routes');
const serviceRoutes = require('../services/service.routes');
const dashboardRoutes = require('../dashboard/dashboard.routes');
const projectController = require('./project.controller');
const demoDataController = require('./demo-data.controller');
const {
  addMemberSchema,
  changeRoleSchema,
  createProjectSchema,
  updateProjectSchema,
} = require('./project.validation');

const router = express.Router();

router.use(requireAuth);

router.post('/', validate(createProjectSchema), asyncHandler(projectController.createProject));
router.get('/', asyncHandler(projectController.listProjects));
router.post(
  '/:projectId/demo-data',
  loadProject,
  requireRole('admin'),
  asyncHandler(demoDataController.createDemoData)
);
router.delete(
  '/:projectId/demo-data',
  loadProject,
  requireRole('admin'),
  asyncHandler(demoDataController.deleteDemoData)
);
router.use('/:projectId/alert-rules', alertRoutes);
router.use('/:projectId/incidents', incidentRoutes);
router.use('/:projectId/services', serviceRoutes);
router.use('/:projectId', dashboardRoutes);
router.get('/:projectId', loadProject, asyncHandler(projectController.getProject));
router.patch(
  '/:projectId',
  loadProject,
  requireRole('admin'),
  validate(updateProjectSchema),
  asyncHandler(projectController.updateProject)
);
router.post(
  '/:projectId/members',
  loadProject,
  requireRole('admin'),
  validate(addMemberSchema),
  asyncHandler(projectController.addMember)
);
router.patch(
  '/:projectId/members/:userId',
  loadProject,
  requireRole('admin'),
  validate(changeRoleSchema),
  asyncHandler(projectController.changeRole)
);
router.delete(
  '/:projectId/members/:userId',
  loadProject,
  requireRole('admin'),
  asyncHandler(projectController.removeMember)
);

module.exports = router;
