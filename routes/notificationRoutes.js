const router = require('express').Router();
const Notification = require('../models/Notification');
const { protect } = require('../middleware/auth');
const { asyncHandler, ok } = require('../utils/http');

router.use(protect);

router.get('/', asyncHandler(async (req, res) => {
    const [items, unread] = await Promise.all([
        Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(20).select('-userId -__v').lean(),
        Notification.countDocuments({ userId: req.user._id, read: false })
    ]);
    ok(res, { items, unread });
}));

router.put('/read', asyncHandler(async (req, res) => {
    await Notification.updateMany({ userId: req.user._id, read: false }, { read: true });
    ok(res, null, 'All read');
}));

module.exports = router;
