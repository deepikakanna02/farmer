const crypto = require('crypto');
const router = require('express').Router();
const { registry } = require('../utils/metrics');
const { ApiError, asyncHandler } = require('../utils/http');

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest();

/** Prometheus format. Closed unless METRICS_TOKEN is set, and then only with that token. */
router.get('/', asyncHandler(async (req, res) => {
    const token = process.env.METRICS_TOKEN;
    const given = (req.headers.authorization || '').replace(/^Bearer /i, '');
    if (!token || !crypto.timingSafeEqual(sha256(given), sha256(token))) throw new ApiError(404, 'Endpoint not found');
    res.set('Content-Type', registry.contentType).send(await registry.metrics());
}));

module.exports = router;
