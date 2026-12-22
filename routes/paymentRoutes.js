const router = require('express').Router();
const crypto = require('crypto');
const Razorpay = require('razorpay');
const { body } = require('express-validator');
const Order = require('../models/Order');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { mongoId } = require('../validators');
const { notify } = require('../services/notificationService');
const { money } = require('../services/dealService');
const { ApiError, asyncHandler, ok } = require('../utils/http');

const keys = () => {
    const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: keySecret } = process.env;
    return keyId && keySecret ? { keyId, keySecret } : null;
};
const requireKeys = () => {
    const found = keys();
    if (!found) throw new ApiError(503, 'Online payment is not switched on');
    return found;
};
const requiredText = (field) => body(field).isString().notEmpty().withMessage(`${field} is required`);

router.use(protect);

// Test keys move no real money, and the page says so.
router.get('/config', (req, res) => {
    const found = keys();
    ok(res, { enabled: Boolean(found), test: Boolean(found?.keyId.startsWith('rzp_test_')) });
});

router.post('/orders/:id', authorize('buyer'), validate(mongoId('id', 'order id')), asyncHandler(async (req, res) => {
    const { keyId, keySecret } = requireKeys();
    const order = await Order.findOne({ _id: req.params.id, buyerId: req.user._id });
    if (!order) throw new ApiError(404, 'Order not found');
    if (order.status === 'cancelled') throw new ApiError(409, 'This order was cancelled');
    if (order.paymentStatus === 'paid') throw new ApiError(409, 'This order is already paid');
    const payment = await new Razorpay({ key_id: keyId, key_secret: keySecret }).orders.create({
        // The amount comes from the order, never from the browser. Razorpay counts in whole paise.
        amount: Math.round(order.total * 100),
        currency: 'INR',
        receipt: String(order._id)
    }).catch((err) => {
        console.error('Razorpay refused the order:', err.error?.description || err.message || 'no answer');
        throw new ApiError(502, 'The payment service did not accept this. Try again later.');
    });
    await Order.updateOne({ _id: order._id }, { razorpayOrderId: payment.id });
    ok(res, { keyId, razorpayOrderId: payment.id, amount: payment.amount, currency: payment.currency }, 'Payment started', 201);
}));

router.post('/orders/:id/verify', authorize('buyer'), validate(
    mongoId('id', 'order id'), requiredText('paymentId'), requiredText('signature')
), asyncHandler(async (req, res) => {
    const { keySecret } = requireKeys();
    const order = await Order.findOne({ _id: req.params.id, buyerId: req.user._id }).select('+razorpayOrderId');
    if (!order?.razorpayOrderId) throw new ApiError(404, 'No payment was started for this order');
    // Signed over the Razorpay id we stored, so a receipt for a cheaper order cannot be reused here.
    const expected = crypto.createHmac('sha256', keySecret).update(`${order.razorpayOrderId}|${req.body.paymentId}`).digest();
    const given = Buffer.from(req.body.signature, 'hex');
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
        throw new ApiError(400, 'Payment could not be verified');
    }
    const paid = await Order.findOneAndUpdate(
        { _id: order._id, paymentStatus: 'unpaid' }, { paymentStatus: 'paid' }, { returnDocument: 'after' }
    );
    if (paid) {
        await notify(req.app.get('socketio'), paid.farmerId, {
            type: 'order', link: '/orders', text: `${req.user.name} paid ${money(paid.total)} for ${paid.cropName}`
        });
    }
    ok(res, null, 'Payment received');
}));

module.exports = router;
