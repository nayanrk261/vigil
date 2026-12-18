const express = require('express');
const loadProject = require('../../middleware/loadProject');
const requireRole = require('../../middleware/requireRole');
const validate = require('../../middleware/validate');
const asyncHandler = require('../../utils/asyncHandler');
const incidentController = require('./incident.controller');
const {
  assignIncidentSchema,
  emptyBodySchema,
  incidentNoteSchema,
  validateIncidentParams,
} = require('./incident.validation');

const router = express.Router({ mergeParams: true });

router.use(validateIncidentParams, loadProject);
router.get('/', asyncHandler(incidentController.listIncidents));
router.get('/:incidentId', asyncHandler(incidentController.getIncident));

router.post(
  '/:incidentId/ack',
  requireRole('admin', 'lead', 'developer'),
  validate(emptyBodySchema),
  asyncHandler(incidentController.acknowledgeIncident)
);
router.post(
  '/:incidentId/assign',
  requireRole('admin', 'lead', 'developer'),
  validate(assignIncidentSchema),
  asyncHandler(incidentController.assignIncident)
);
router.post(
  '/:incidentId/notes',
  requireRole('admin', 'lead', 'developer'),
  validate(incidentNoteSchema),
  asyncHandler(incidentController.addIncidentNote)
);
router.post(
  '/:incidentId/resolve',
  requireRole('admin', 'lead', 'developer'),
  validate(emptyBodySchema),
  asyncHandler(incidentController.resolveIncident)
);
router.post(
  '/:incidentId/reopen',
  requireRole('admin', 'lead', 'developer'),
  validate(emptyBodySchema),
  asyncHandler(incidentController.reopenIncident)
);

module.exports = router;
