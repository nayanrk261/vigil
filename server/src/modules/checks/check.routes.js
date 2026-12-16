const express = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const checkController = require('./check.controller');

const router = express.Router({ mergeParams: true });

router.get('/', asyncHandler(checkController.listChecks));

module.exports = router;
