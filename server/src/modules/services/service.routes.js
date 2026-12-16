const express = require('express');
const loadProject = require('../../middleware/loadProject');
const requireRole = require('../../middleware/requireRole');
const validate = require('../../middleware/validate');
const asyncHandler = require('../../utils/asyncHandler');
const checkRoutes = require('../checks/check.routes');
const serviceController = require('./service.controller');
const { createServiceSchema, updateServiceSchema } = require('./service.validation');

const router = express.Router({ mergeParams: true });

router.use(loadProject);
router.use('/:serviceId/checks', checkRoutes);

router.post(
  '/',
  requireRole('admin'),
  validate(createServiceSchema),
  asyncHandler(serviceController.createService)
);
router.get('/', asyncHandler(serviceController.listServices));
router.get('/:serviceId', asyncHandler(serviceController.getService));
router.patch(
  '/:serviceId',
  requireRole('admin'),
  validate(updateServiceSchema),
  asyncHandler(serviceController.updateService)
);

module.exports = router;
