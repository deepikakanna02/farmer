const router = require('express').Router();
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { positive } = require('../validators');
const { ApiError, asyncHandler, ok } = require('../utils/http');

const requireKeys = () => {
    const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret } = process.env;
    if (!keyId || !keySecret) throw new ApiError(503, 'Payments are not switched on');
    return { keyId, keySecret };
};

const requiredText = (field) => body(field).isString().notEmpty().withMessage(`${field} is required`);

router.use(protect);

router.post('/create-order', validate(positive('amount', 'Amount', 1e7)), asyncHandler(async (req, res) => {
    const { keyId, keySecret } = requireKeys();
    const order = await new Razorpay({ key_id: keyId, key_secret: keySecret }).orders.create({
        // Razorpay counts in paise and rejects fractions; 45.1 * 100 is 4510.000000000001 in floating point.
        amount: Math.round(req.body.amount * 100),
        currency: 'INR',
        receipt: `receipt_${Date.now()}`
    });
    ok(res, { orderId: order.id, amount: order.amount, currency: order.currency }, 'Payment started', 201);
}));

router.post('/verify-payment', validate(
    requiredText('order_id'), requiredText('payment_id'), requiredText('signature')
), asyncHandler(async (req, res) => {
    const { keySecret } = requireKeys();
    const { order_id: orderId, payment_id: paymentId, signature } = req.body;
    const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest();
    const given = Buffer.from(signature, 'hex');
    // Constant-time comparison, so response time does not leak how much of the signature matched.
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
        throw new ApiError(400, 'Payment could not be verified');
    }
    ok(res, null, 'Payment verified');
}));

module.exports = router;
