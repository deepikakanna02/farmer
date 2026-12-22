const Advertisement = require('../models/Advertisement');
const { saveImages } = require('../services/imageService');
const { ApiError, asyncHandler, ok } = require('../utils/http');

exports.createAd = asyncHandler(async (req, res) => {
    const { cropName, quantity, pricePerKg, harvestTime, village, district, state, description } = req.body;
    const ad = await Advertisement.create({
        cropName, quantity, pricePerKg, harvestTime, description,
        farmLocation: { village, district, state },
        images: await saveImages(req.files),
        farmerId: req.user._id
    });
    return ok(res, ad, 'Listing posted. A representative will verify it soon.', 201);
});

exports.getAds = asyncHandler(async (req, res) => {
    // Buyers see verified listings, farmers see their own, representatives see everything.
    const filter = { buyer: { isVerified: true }, farmer: { farmerId: req.user._id } }[req.user.role] || {};
    const ads = await Advertisement.find(filter)
        .sort({ createdAt: -1 })
        .populate('farmerId', 'name')
        .populate('verifiedBy', 'name');
    return ok(res, ads);
});

exports.getAdById = asyncHandler(async (req, res) => {
    const ad = await Advertisement.findById(req.params.id)
        .populate('farmerId', 'name')
        .populate('verifiedBy', 'name');
    const isOwner = ad?.farmerId?._id.equals(req.user._id);
    // 404, not 403, so an unverified listing does not reveal that it exists.
    if (!ad || !(ad.isVerified || isOwner || req.user.role === 'representative')) {
        throw new ApiError(404, 'Listing not found');
    }
    return ok(res, ad);
});

exports.verifyAd = asyncHandler(async (req, res) => {
    const ad = await Advertisement.findOneAndUpdate(
        { _id: req.params.id, isVerified: false },
        { isVerified: true, verifiedBy: req.user._id },
        { returnDocument: 'after' }
    );
    if (ad) return ok(res, ad, 'Listing verified');
    if (await Advertisement.exists({ _id: req.params.id })) throw new ApiError(409, 'This listing is already verified');
    throw new ApiError(404, 'Listing not found');
});
