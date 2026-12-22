const Offer = require('../models/Offer');
const Advertisement = require('../models/Advertisement');
const { ApiError, asyncHandler, ok } = require('../utils/http');

exports.createOffer = asyncHandler(async (req, res) => {
    const { adId, offerPrice } = req.body;
    if (!(await Advertisement.exists({ _id: adId, isVerified: true }))) throw new ApiError(404, 'Listing not found');
    const offer = await Offer.create({ adId, buyerId: req.user._id, offerPrice }).catch((err) => {
        throw err.code === 11000
            ? new ApiError(409, 'You already have an open offer on this listing')
            : err;
    });
    ok(res, offer, 'Offer sent to the farmer', 201);
});

exports.getOffersForAd = asyncHandler(async (req, res) => {
    const ad = await Advertisement.findById(req.params.adId).select('farmerId');
    if (!ad) throw new ApiError(404, 'Listing not found');
    // The farmer sees every offer on their listing. A buyer sees only their own, never a rival's price or contact details.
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
        .populate({
            path: 'adId',
            select: 'cropName pricePerKg farmLocation farmerId',
            populate: { path: 'farmerId', select: 'name' }
        })
        .populate('buyerId', 'name email contactNumber'));
});

exports.respondToOffer = asyncHandler(async (req, res) => {
    /** @type {any} */
    const offer = await Offer.findById(req.params.id).populate('adId', 'farmerId');
    if (!offer?.adId) throw new ApiError(404, 'Offer not found');
    if (!offer.adId.farmerId.equals(req.user._id)) {
        throw new ApiError(403, 'Only the farmer who owns this listing can answer its offers');
    }
    // Matching on "pending" in the update means an answered offer can never be flipped.
    const updated = await Offer.findOneAndUpdate(
        { _id: offer._id, status: 'pending' },
        { status: req.body.action === 'accept' ? 'accepted' : 'rejected' },
        { returnDocument: 'after' }
    );
    if (!updated) throw new ApiError(409, `This offer was already ${offer.status}`);
    ok(res, updated, `Offer ${updated.status}`);
});
