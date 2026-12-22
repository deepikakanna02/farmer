const router = require('express').Router();
const { pipeline } = require('stream');
const validate = require('../middleware/validate');
const { mongoId } = require('../validators');
const { findImage } = require('../services/imageService');
const { asyncHandler } = require('../utils/http');

// Public, because <img> tags cannot send a login token. Ids are not guessable and photos never change.
router.get('/:id', validate(mongoId('id', 'photo id')), asyncHandler(async (req, res) => {
    const { contentType, length, stream } = await findImage(req.params.id);
    res.set({
        'Content-Type': contentType,
        'Content-Length': String(length),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'Cross-Origin-Resource-Policy': 'cross-origin'
    });
    pipeline(stream, res, (err) => { if (err && !res.headersSent) res.sendStatus(500); });
}));

module.exports = router;
