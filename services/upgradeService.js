const Advertisement = require('../models/Advertisement');
const Offer = require('../models/Offer');

/**
 * Fills in fields that older documents do not have. Safe to run on every start:
 * it only touches documents that are missing something, and never removes anything.
 */
const upgradeOldDocuments = async () => {
    let changed = 0;
    for await (const ad of Advertisement.find({ keywords: { $exists: false } })) {
        // Defaults fill these in memory; marking them makes the save write them. The save hook sets the search fields.
        ad.markModified('availableQuantity');
        ad.markModified('isActive');
        await ad.save({ validateBeforeSave: false });
        changed += 1;
    }
    for await (const offer of Offer.find({ open: { $exists: false } }).lean()) {
        const ad = await Advertisement.findById(offer.adId).select('quantity');
        const quantity = offer.quantity || ad?.quantity || 0;
        const history = [{ by: 'buyer', price: offer.offerPrice, quantity, at: offer.createdAt }];
        const open = offer.status === 'pending' && Boolean(ad);
        await Offer.updateOne({ _id: offer._id }, { open, quantity, history }).catch((err) => {
            // An old duplicate of an offer that is already open: keep it, but as closed.
            if (err.code !== 11000) throw err;
            return Offer.updateOne({ _id: offer._id }, { open: false, status: 'withdrawn', quantity, history });
        });
        changed += 1;
    }
    return changed;
};

module.exports = { upgradeOldDocuments };
