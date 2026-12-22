const multer = require('multer');
const { ApiError } = require('../utils/http');

const notFound = (req, res) => {
    res.status(404).json({ success: false, message: 'Endpoint not found', data: null });
};

/** Maps known errors to the right status. Anything unknown is logged and answered with a plain 500. */
const toResponse = (err) => {
    if (err.name === 'CastError') return [400, `Invalid ${err.path === '_id' ? 'id' : err.path}`];
    if (err.name === 'ValidationError') {
        return [400, Object.values(err.errors).map((e) => e.message).join('. ')];
    }
    if (err.code === 11000) return [409, 'That already exists'];
    if (err instanceof multer.MulterError) {
        const messages = {
            LIMIT_FILE_SIZE: 'Each photo must be 5 MB or smaller',
            LIMIT_FILE_COUNT: 'You can add up to 4 photos',
            LIMIT_UNEXPECTED_FILE: 'You can add up to 4 photos'
        };
        return [400, messages[err.code] || 'Upload failed'];
    }
    if (err.type === 'entity.parse.failed') return [400, 'The request body is not valid JSON'];
    if (err.type === 'entity.too.large') return [413, 'The request body is too large'];
    // ApiError messages are written for the user, whatever the status. Other libraries' only below 500.
    if (err instanceof ApiError || err.status < 500) return [err.status, err.message];
    return null;
};

// Express recognises error middleware by its four arguments.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
    const known = toResponse(err);
    if (known) return res.status(known[0]).json({ success: false, message: known[1], data: null });
    console.error(`Request ${req.id} failed:`, err);
    return res.status(500).json({ success: false, message: 'Something went wrong on our side', data: null });
};

module.exports = { notFound, errorHandler };
