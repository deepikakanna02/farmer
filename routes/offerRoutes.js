const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { positive, mongoId, bodyId } = require('../validators');
const { createOffer, getOffersForAd, getMyOffers, respondToOffer } = require('../controllers/offerController');

router.use(protect);

router.post('/', authorize('buyer'), validate(
    bodyId('adId', 'Listing'),
    positive('offerPrice', 'Offer price', 1e6)
), createOffer);
router.get('/my', authorize('buyer', 'farmer'), getMyOffers);
router.get('/:adId', validate(mongoId('adId', 'listing id')), getOffersForAd);
router.put('/:id/respond', authorize('farmer'), validate(
    mongoId('id', 'offer id'),
    body('action').isIn(['accept', 'reject']).withMessage("Action must be 'accept' or 'reject'")
), respondToOffer);

module.exports = router;
