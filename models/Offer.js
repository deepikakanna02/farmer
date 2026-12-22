const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const offerSchema = new mongoose.Schema({
    adId: { type: ObjectId, ref: 'Advertisement', required: true },
    buyerId: { type: ObjectId, ref: 'User', required: true },
    // The latest terms on the table.
    offerPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, min: 0 },
    // pending: the farmer answers next. countered: the buyer answers next.
    status: { type: String, enum: ['pending', 'countered', 'accepted', 'rejected', 'withdrawn'], default: 'pending' },
    open: { type: Boolean, default: true },
    history: [{
        _id: false,
        by: { type: String, enum: ['buyer', 'farmer'] },
        price: Number,
        quantity: Number,
        at: { type: Date, default: Date.now }
    }],
    createdAt: { type: Date, default: Date.now }
});

// One open offer per buyer and listing, even when two requests arrive together.
offerSchema.index({ adId: 1, buyerId: 1 }, { unique: true, partialFilterExpression: { open: true }, name: 'one_open_offer' });
offerSchema.index({ buyerId: 1, createdAt: -1 });

module.exports = mongoose.model('Offer', offerSchema);
