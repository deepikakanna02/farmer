const { body, param } = require('express-validator');

const text = (field, label, max = 200) => body(field)
    .isString().withMessage(`${label} is required`).bail()
    .trim().notEmpty().withMessage(`${label} is required`).bail()
    .isLength({ max }).withMessage(`${label} must be ${max} characters or fewer`);

/** A number above 0. With `when`, it is only checked if that other check passes. */
const positive = (field, label, max, when) => (when ? body(field).if(when) : body(field))
    .not().isArray().withMessage(`${label} must be a number`).bail()
    .isFloat({ gt: 0, max }).withMessage(`${label} must be more than 0 and at most ${max}`).bail()
    .toFloat();

const email = () => body('email')
    .isString().withMessage('Email is required').bail()
    .trim().isEmail().withMessage('Enter a valid email address').bail()
    .customSanitizer((value, { req }) => {
        req.emailAsTyped = value;
        return value.toLowerCase();
    });

const newPassword = () => body('password')
    .isString().withMessage('Password is required').bail()
    // bcrypt ignores everything after 72 bytes, so a longer password would be silently cut.
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters').bail()
    .custom((value) => Buffer.byteLength(value) <= 72).withMessage('Password must be 72 characters or fewer');

const mongoId = (field, label = 'id') => param(field).isMongoId().withMessage(`Invalid ${label}`);
const bodyId = (field, label) => body(field).isString().withMessage(`${label} is required`).bail()
    .isMongoId().withMessage(`Invalid ${label}`);

module.exports = { text, positive, email, newPassword, mongoId, bodyId };
