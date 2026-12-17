const express = require('express');
const loadProject = require('../../middleware/loadProject');
const validate = require('../../middleware/validate');
const asyncHandler = require('../../utils/asyncHandler');
const alertController = require('./alert.controller');
const {
  createAlertRuleSchema,
  updateAlertRuleSchema,
  validateAlertRuleParams,
} = require('./alert.validation');

const router = express.Router({ mergeParams: true });

router.use(validateAlertRuleParams, loadProject);
router.post('/', validate(createAlertRuleSchema), asyncHandler(alertController.createAlertRule));
router.get('/', asyncHandler(alertController.listAlertRules));
router.patch(
  '/:ruleId',
  validateAlertRuleParams,
  validate(updateAlertRuleSchema),
  asyncHandler(alertController.updateAlertRule)
);
router.delete(
  '/:ruleId',
  validateAlertRuleParams,
  asyncHandler(alertController.deleteAlertRule)
);

module.exports = router;
