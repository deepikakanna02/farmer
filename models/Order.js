const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

const orderSchema = new mongoose.Schema({
    // Unique: accepting one offer can never create two orders.
    offerId: { type: ObjectId, ref: 'Offer', required: true, unique: true },
    adId: { type: ObjectId, ref: 'Advertisement', required: true },
    buyerId: { type: ObjectId, ref: 'User', required: true },
    farmerId: { type: ObjectId, ref: 'User', required: true },
    // Copied from the listing, so old orders stay correct when the listing changes.
    cropName: { type: String, required: true },
    quantity: { type: Number, required: true },
    pricePerKg: { type: Number, required: true },
    total: { type: Number, required: true },
    status: { type: String, enum: ['confirmed', 'dispatched', 'delivered', 'cancelled'], default: 'confirmed' },
    paymentStatus: { type: String, enum: ['unpaid', 'paid'], default: 'unpaid' },
    razorpayOrderId: { type: String, default: null, select: false },
    createdAt: { type: Date, default: Date.now }
});

orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ farmerId: 1, createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
