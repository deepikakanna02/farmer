const { validationResult } = require('express-validator');
const { ApiError } = require('../utils/http');

/**
 * Runs express-validator chains and answers 400 with the first problem.
 * Every chain checks isString/isFloat first, so an object such as {"$gt": ""} never reaches a query.
 */
const validate = (...chains) => [
    ...chains,
    (req, res, next) => {
        const [first] = validationResult(req).array();
        return next(first ? new ApiError(400, first.msg) : undefined);
    }
];

module.exports = validate;
