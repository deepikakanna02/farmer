const router = require('express').Router();
const { body } = require('express-validator');
const Order = require('../models/Order');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { mongoId } = require('../validators');
const { moveOrder } = require('../services/dealService');
const { asyncHandler, ok } = require('../utils/http');

router.use(protect, authorize('buyer', 'farmer'));

router.get('/', asyncHandler(async (req, res) => {
    const mine = { [req.user.role === 'farmer' ? 'farmerId' : 'buyerId']: req.user._id };
    // Contact details are shared only once there is a confirmed order between the two.
    ok(res, await Order.find(mine)
        .sort({ createdAt: -1 })
        .limit(100)
        .populate('buyerId', 'name email contactNumber')
        .populate('farmerId', 'name email contactNumber'));
}));

router.put('/:id/status', validate(
    mongoId('id', 'order id'),
    body('status').isIn(['dispatched', 'delivered', 'cancelled']).withMessage('Choose dispatched, delivered or cancelled')
), asyncHandler(async (req, res) => {
    const order = await moveOrder(req.app.get('socketio'), req.user, req.params.id, req.body.status);
    ok(res, order, `Order ${order.status}`);
}));

module.exports = router;
