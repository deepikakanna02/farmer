const Offer = require('../models/Offer');
const Advertisement = require('../models/Advertisement');
const { createOffer, answerOffer } = require('../services/dealService');
const { ApiError, asyncHandler, ok } = require('../utils/http');

exports.createOffer = asyncHandler(async (req, res) => {
    ok(res, await createOffer(req.app.get('socketio'), req.user, req.body), 'Offer sent to the farmer', 201);
});

exports.getOffersForAd = asyncHandler(async (req, res) => {
    const ad = await Advertisement.findById(req.params.adId).select('farmerId');
    if (!ad) throw new ApiError(404, 'Listing not found');
    // The farmer sees every offer on their listing. A buyer sees only their own, never a rival's price or contact details.
    /** @type {any} */
    const filter = { adId: ad._id };
    if (!ad.farmerId.equals(req.user._id)) {
        if (req.user.role !== 'buyer') throw new ApiError(403, 'Only the farmer who owns this listing can see its offers');
        filter.buyerId = req.user._id;
    }
    ok(res, await Offer.find(filter).sort({ createdAt: -1 }).populate('buyerId', 'name email contactNumber'));
});

exports.getMyOffers = asyncHandler(async (req, res) => {
    // Buyers see the offers they made, farmers the offers on their listings.
    /** @type {any} */
    const filter = req.user.role === 'farmer'
        ? { adId: { $in: await Advertisement.distinct('_id', { farmerId: req.user._id }) } }
        : { buyerId: req.user._id };
    ok(res, await Offer.find(filter)
        .sort({ createdAt: -1 })
        .limit(100)
        .populate({
            path: 'adId',
            select: 'cropName pricePerKg availableQuantity farmLocation farmerId',
            populate: { path: 'farmerId', select: 'name' }
        })
        .populate('buyerId', 'name'));
});

exports.answerOffer = asyncHandler(async (req, res) => {
    const result = await answerOffer(req.app.get('socketio'), req.user, req.params.id, req.body);
    ok(res, result, `Offer ${result.offer.status}`);
});
