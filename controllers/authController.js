const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { env } = require('../config/env');
const { sendPasswordResetEmail, canSendEmail } = require('../utils/emailService');
const { demoEnabled, demoUser } = require('../services/demoService');
const { ApiError, asyncHandler, ok } = require('../utils/http');

const session = (user) => ({
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    token: jwt.sign({ id: user._id, role: user.role }, env.jwtSecret, { expiresIn: '7d' })
});

const RESET_LIFE = 60 * 60 * 1000;
const RESET_PAUSE = 2 * 60 * 1000;

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

// Accounts made before emails were lower-cased still match on the exact spelling.
const byEmail = (req) => ({ email: { $in: [req.body.email, req.emailAsTyped] } });

// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', 10);

const sameCode = (given, expected) => {
    const digest = (v) => crypto.createHash('sha256').update(String(v || '')).digest();
    return crypto.timingSafeEqual(digest(given), digest(expected));
};

/** Representatives verify listings, so the role cannot be open to anyone who asks for it. */
const assertMayBeRepresentative = (inviteCode) => {
    if (!env.repInviteCode && !env.isProduction) return;
    if (!env.repInviteCode || !sameCode(inviteCode, env.repInviteCode)) {
        throw new ApiError(403, 'A valid invite code is needed to join as a representative');
    }
};

exports.register = asyncHandler(async (req, res) => {
    const { name, email, password, role, contactNumber, inviteCode } = req.body;
    if (role === 'representative') assertMayBeRepresentative(inviteCode);
    if (await User.exists(byEmail(req))) throw new ApiError(409, 'An account with this email already exists');
    const user = await User.create({ name, email, password, role, contactNumber });
    return ok(res, session(user), 'Account created', 201);
});

exports.login = asyncHandler(async (req, res) => {
    const user = await User.findOne(byEmail(req));
    const matches = await bcrypt.compare(req.body.password, user?.password || DUMMY_HASH);
    if (!user || !matches) throw new ApiError(401, 'Wrong email or password');
    return ok(res, session(user), 'Logged in');
});

exports.me = asyncHandler(async (req, res) => {
    const { _id, name, email, role } = req.user;
    ok(res, { _id, name, email, role });
});

exports.demoLogin = asyncHandler(async (req, res) => {
    const user = demoEnabled() && await demoUser(req.body.role);
    if (!user) throw new ApiError(404, 'The demo is switched off');
    return ok(res, session(user), 'Logged in to the demo');
});

exports.forgotPassword = asyncHandler(async (req, res) => {
    // The same answer for every address, so it does not reveal who has an account.
    if (!canSendEmail()) throw new ApiError(503, 'This server has no email set up, so it cannot send reset links.');
    const user = await User.findOne(byEmail(req));
    // Demo accounts are shared, so nobody may take one over.
    // The pause keeps anyone from flooding an inbox or using up the daily email limit.
    const sentJustNow = user?.resetPasswordExpires?.getTime() > Date.now() + RESET_LIFE - RESET_PAUSE;
    if (user && !user.isDemo && !sentJustNow) {
        const token = crypto.randomBytes(32).toString('hex');
        // Only the hash is stored, so a database leak does not expose working links.
        user.resetPasswordToken = sha256(token);
        user.resetPasswordExpires = new Date(Date.now() + RESET_LIFE);
        await user.save({ validateBeforeSave: false });
        // Not awaited: a slow or failing mail server must not reveal that the account exists.
        sendPasswordResetEmail(user.email, token)
            .catch((err) => console.error('Could not send the reset email:', err.message));
    }
    return ok(res, null, 'If that email has an account, a reset link is on its way. Look in your spam folder too.');
});

exports.resetPassword = asyncHandler(async (req, res) => {
    const user = await User.findOne({
        resetPasswordToken: sha256(req.params.token),
        resetPasswordExpires: { $gt: new Date() }
    });
    if (!user) throw new ApiError(400, 'This reset link is invalid or has expired');
    user.password = req.body.password;
    user.resetPasswordToken = null;
    user.resetPasswordExpires = null;
    await user.save();
    return ok(res, null, 'Password updated. You can log in now.');
});
