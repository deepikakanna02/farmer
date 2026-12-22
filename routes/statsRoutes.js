const router = require('express').Router();
const { protect } = require('../middleware/auth');
const { statsFor } = require('../services/statsService');
const { asyncHandler, ok } = require('../utils/http');

router.get('/', protect, asyncHandler(async (req, res) => ok(res, await statsFor(req.user))));

module.exports = router;
