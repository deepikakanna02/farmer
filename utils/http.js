/** An error whose message is safe to show to the person who made the request. */
class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

/** Sends rejected promises to the error middleware (Express 4 does not do this itself). */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const ok = (res, data, message = 'OK', status = 200) =>
    res.status(status).json({ success: true, message, data });

module.exports = { ApiError, asyncHandler, ok };
