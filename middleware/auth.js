const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { env } = require('../config/env');
const { ApiError, asyncHandler } = require('../utils/http');

/** Returns the user a token belongs to. Shared by the REST API and the sockets. */
const userFromToken = async (token) => {
    if (!token) throw new ApiError(401, 'Please log in');
    /** @type {any} */
    let decoded;
    try {
        decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    } catch {
        throw new ApiError(401, 'Your session has expired. Please log in again');
    }
    const user = await User.findById(decoded.id).select('-password -resetPasswordToken -resetPasswordExpires');
    if (!user) throw new ApiError(401, 'Your session has expired. Please log in again');
    // A password reset logs out every device that was signed in before it.
    if (user.passwordChangedAt && decoded.iat * 1000 < user.passwordChangedAt.getTime()) {
        throw new ApiError(401, 'Your password was changed. Please log in again');
    }
    return user;
};

const protect = asyncHandler(async (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    req.user = await userFromToken(/^bearer$/i.test(scheme) ? token : null);
    next();
});

const authorize = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
        return next(new ApiError(403, `Only a ${roles.join(' or ')} can do this`));
    }
    return next();
};

module.exports = { protect, authorize, userFromToken };
