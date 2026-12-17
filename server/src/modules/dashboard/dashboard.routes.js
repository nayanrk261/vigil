const express = require('express');
const loadProject = require('../../middleware/loadProject');
const asyncHandler = require('../../utils/asyncHandler');
const dashboardController = require('./dashboard.controller');

const router = express.Router({ mergeParams: true });

router.use(loadProject);
router.get('/summary', asyncHandler(dashboardController.getSummary));
router.get(
  '/services/:serviceId/stats',
  asyncHandler(dashboardController.getServiceStats)
);

module.exports = router;
