const Advertisement = require('../models/Advertisement');
const { saveImages } = require('../services/imageService');
const { notify } = require('../services/notificationService');
const { priceInsight } = require('../services/statsService');
const { ApiError, asyncHandler, ok } = require('../utils/http');

const { words } = Advertisement;
const PAGE_SIZE = 12;

const SORTS = {
    newest: { createdAt: -1, _id: -1 },
    'price-low': { pricePerKg: 1, _id: 1 },
    'price-high': { pricePerKg: -1, _id: -1 },
    harvest: { harvestTime: 1, _id: 1 }
};

const STATUSES = {
    waiting: { isVerified: false, rejectionReason: null, isActive: true },
    verified: { isVerified: true, isActive: true },
    rejected: { isVerified: false, rejectionReason: { $ne: null }, isActive: true },
    closed: { isActive: false }
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
    const { q, state, status, minPrice, maxPrice, sort = 'newest', page = 1 } = req.query;
    // Buyers see verified listings, farmers see their own, representatives see everything.
    /** @type {any} */
    const filter = {
        buyer: { ...STATUSES.verified, availableQuantity: { $gt: 0 } },
        farmer: { farmerId: req.user._id, ...STATUSES[status] },
        representative: { ...STATUSES[status] }
    }[req.user.role];

    // Every word must match the start of a keyword. An anchored pattern can use the index.
    const terms = words(q).slice(0, 5);
    if (terms.length) filter.$and = terms.map((term) => ({ keywords: { $regex: `^${escapeRegex(term)}` } }));
    if (state) filter['farmLocation.state'] = state;
    if (minPrice || maxPrice) {
        filter.pricePerKg = { ...(minPrice && { $gte: minPrice }), ...(maxPrice && { $lte: maxPrice }) };
    }

    const [items, total] = await Promise.all([
        Advertisement.find(filter)
            .sort(SORTS[sort])
            .skip((page - 1) * PAGE_SIZE)
            .limit(PAGE_SIZE)
            .populate('farmerId', 'name')
            .populate('verifiedBy', 'name')
            .lean(),
        Advertisement.countDocuments(filter)
    ]);
    return ok(res, { items, total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) });
});

/** The states that have something to buy, for the filter list. */
exports.getStates = asyncHandler(async (req, res) => {
    ok(res, (await Advertisement.distinct('farmLocation.state', STATUSES.verified)).sort());
});

exports.getAdById = asyncHandler(async (req, res) => {
    const ad = await Advertisement.findById(req.params.id)
        .select('+crop')
        .populate('farmerId', 'name')
        .populate('verifiedBy', 'name')
        .lean();
    const isOwner = ad?.farmerId?._id.equals(req.user._id);
    const isPublic = ad?.isVerified && ad.isActive;
    // 404, not 403, so an unverified listing does not reveal that it exists.
    if (!ad || !(isPublic || isOwner || req.user.role === 'representative')) {
        throw new ApiError(404, 'Listing not found');
    }
    const { crop, ...listing } = ad;
    return ok(res, { ...listing, market: await priceInsight({ _id: ad._id, crop }) });
});

exports.updateAd = asyncHandler(async (req, res) => {
    const { pricePerKg, availableQuantity, description, isActive } = req.body;
    const change = Object.fromEntries(
        Object.entries({ pricePerKg, availableQuantity, description, isActive }).filter(([, v]) => v !== undefined)
    );
    if (!Object.keys(change).length) throw new ApiError(400, 'Nothing to change');
    // The words were part of what the representative checked, so new words need a new check. So does fixing a rejected listing.
    const current = await Advertisement.findOne({ _id: req.params.id, farmerId: req.user._id }).select('description');
    if (!current) throw new ApiError(404, 'Listing not found');
    if (description !== undefined && description !== current.description) {
        Object.assign(change, { isVerified: false, verifiedBy: null, rejectionReason: null });
    }
    const ad = await Advertisement.findOneAndUpdate(
        { _id: req.params.id, farmerId: req.user._id }, change, { returnDocument: 'after' }
    );
    return ok(res, ad, 'Listing updated');
});

/** Verifies or rejects a listing that is still waiting. */
const review = (change, text) => asyncHandler(async (req, res) => {
    const ad = await Advertisement.findOneAndUpdate(
        { _id: req.params.id, ...STATUSES.waiting }, change(req), { returnDocument: 'after' }
    );
    if (!ad) {
        if (await Advertisement.exists({ _id: req.params.id })) throw new ApiError(409, 'This listing was already reviewed');
        throw new ApiError(404, 'Listing not found');
    }
    await notify(req.app.get('socketio'), ad.farmerId, { type: 'listing', link: `/ads/${ad._id}`, text: text(ad) });
    return ok(res, ad, text(ad));
});

exports.verifyAd = review(
    (req) => ({ isVerified: true, verifiedBy: req.user._id }),
    (ad) => `Your ${ad.cropName} listing is verified and buyers can see it`
);

exports.rejectAd = review(
    (req) => ({ rejectionReason: req.body.reason, verifiedBy: null }),
    (ad) => `Your ${ad.cropName} listing needs a change: ${ad.rejectionReason}`
);

exports.SORTS = SORTS;
exports.STATUSES = STATUSES;
