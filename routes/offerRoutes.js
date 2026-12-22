const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { positive, mongoId, bodyId } = require('../validators');
const { createOffer, getOffersForAd, getMyOffers, answerOffer } = require('../controllers/offerController');

router.use(protect);

router.post('/', authorize('buyer'), validate(
    bodyId('adId', 'Listing'),
    positive('offerPrice', 'Offer price', 1e6),
    positive('quantity', 'Quantity', 1e7)
), createOffer);
router.get('/my', authorize('buyer', 'farmer'), getMyOffers);
router.get('/:adId', validate(mongoId('adId', 'listing id')), getOffersForAd);
router.put('/:id/respond', authorize('buyer', 'farmer'), validate(
    mongoId('id', 'offer id'),
    body('action').isIn(['accept', 'reject', 'counter', 'withdraw']).withMessage('Choose accept, reject, counter or withdraw'),
    positive('price', 'Price', 1e6, body('action').equals('counter')),
    positive('quantity', 'Quantity', 1e7).optional()
), answerOffer);

module.exports = router;
