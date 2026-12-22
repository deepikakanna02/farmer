const mongoose = require('mongoose');

/** Lower-case words of a text, for prefix search. */
const words = (text) => String(text || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];

const adSchema = new mongoose.Schema({
    cropName: { type: String, required: true },
    // What the farmer listed, and what is still unsold.
    quantity: { type: Number, required: true, min: 0 },
    availableQuantity: { type: Number, min: 0, default() { return this.quantity; } },
    pricePerKg: { type: Number, required: true, min: 0 },
    harvestTime: { type: Date, required: true },
    farmLocation: {
        village: { type: String, required: true },
        district: { type: String, required: true },
        state: { type: String, required: true }
    },
    description: { type: String, required: true },
    images: [{ type: String }],
    isVerified: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectionReason: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Crop and place in lower case, one word each. "tom" finds "Tomato" through the index.
    keywords: { type: [String], select: false },
    crop: { type: String, select: false },
    createdAt: { type: Date, default: Date.now }
});

adSchema.pre('save', function setSearchFields() {
    const { village, district, state } = this.farmLocation;
    this.keywords = [...new Set([this.cropName, village, district, state].flatMap(words))];
    this.crop = words(this.cropName).join(' ');
});

// Each sort order of the market page. They end in _id because the sort does; without it MongoDB sorts every match itself.
adSchema.index({ isVerified: 1, isActive: 1, createdAt: -1, _id: -1 });
adSchema.index({ isVerified: 1, isActive: 1, harvestTime: 1, _id: 1 });
// Counts what is on sale from the index alone, without opening every listing.
adSchema.index({ isVerified: 1, isActive: 1, availableQuantity: 1 });
adSchema.index({ isVerified: 1, isActive: 1, keywords: 1 });
adSchema.index({ isVerified: 1, isActive: 1, pricePerKg: 1, _id: 1 });
adSchema.index({ crop: 1, isVerified: 1 });
adSchema.index({ farmerId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('Advertisement', adSchema);
module.exports.words = words;
