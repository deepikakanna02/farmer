const Advertisement = require('../models/Advertisement');
const Offer = require('../models/Offer');
const Order = require('../models/Order');
const { ApiError } = require('../utils/http');
const { notify } = require('./notificationService');

const money = (n) => `Rs. ${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const terms = (o) => `${o.quantity} kg at ${money(o.offerPrice)}/kg`;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

const OFFERS_PAGE = '/my-offers';
const ORDERS_PAGE = '/orders';

const createOffer = async (io, buyer, { adId, offerPrice, quantity }) => {
    const ad = await Advertisement.findOne({ _id: adId, isVerified: true, isActive: true });
    if (!ad) throw new ApiError(404, 'Listing not found');
    if (quantity > ad.availableQuantity) throw new ApiError(400, `Only ${ad.availableQuantity} kg is available`);
    const offer = await Offer.create({
        adId, buyerId: buyer._id, offerPrice, quantity,
        history: [{ by: 'buyer', price: offerPrice, quantity }]
    }).catch((err) => {
        throw err.code === 11000 ? new ApiError(409, 'You already have an open offer on this listing') : err;
    });
    await notify(io, ad.farmerId, {
        type: 'offer', link: OFFERS_PAGE, text: `${buyer.name} offered ${terms(offer)} for ${ad.cropName}`
    });
    return offer;
};

/** Finds the offer and which side of it this person is on. */
const partyTo = async (user, offerId) => {
    const offer = await Offer.findById(offerId);
    const ad = offer && await Advertisement.findById(offer.adId);
    if (!ad) throw new ApiError(404, 'Offer not found');
    const side = (ad.farmerId.equals(user._id) && 'farmer') || (offer.buyerId.equals(user._id) && 'buyer');
    if (!side) throw new ApiError(403, 'You are not part of this offer');
    return { offer, ad, side, other: side === 'farmer' ? offer.buyerId : ad.farmerId };
};

/** Whose answer each open status is waiting for. */
const TURN = { pending: 'farmer', countered: 'buyer' };

/**
 * Moves an offer from exactly the state that was read. If anything about it changed in the
 * meantime (another tab, the other side), nothing matches and the person is told to look again.
 */
const moveOffer = async (offer, change) => {
    const moved = await Offer.findOneAndUpdate(
        { _id: offer._id, status: offer.status, offerPrice: offer.offerPrice, quantity: offer.quantity },
        change,
        { returnDocument: 'after' }
    );
    if (!moved) throw new ApiError(409, 'This offer has just changed. Refresh to see the latest');
    return moved;
};

/**
 * Accepting takes the stock first, with the check and the subtraction in one atomic update.
 * Two accepted offers can therefore never sell the same crop. If a later step fails the stock
 * goes back; if the process dies in between, stock is too low rather than oversold.
 */
const accept = async (io, user, { offer, ad, other }) => {
    const { quantity } = offer;
    const reserved = await Advertisement.findOneAndUpdate(
        { _id: ad._id, isActive: true, availableQuantity: { $gte: quantity } },
        { $inc: { availableQuantity: -quantity } },
        { returnDocument: 'after' }
    );
    if (!reserved) throw new ApiError(409, 'There is not enough of this crop left for this offer');

    let accepted;
    try {
        accepted = await moveOffer(offer, { status: 'accepted', open: false });
        const order = await Order.create({
            offerId: offer._id, adId: ad._id, buyerId: offer.buyerId, farmerId: ad.farmerId,
            cropName: ad.cropName, quantity, pricePerKg: offer.offerPrice, total: round2(quantity * offer.offerPrice)
        });
        await notify(io, other, {
            type: 'order', link: ORDERS_PAGE, text: `${user.name} accepted ${terms(offer)} for ${ad.cropName}. The order is confirmed`
        });
        return { offer: accepted, order };
    } catch (err) {
        await Advertisement.updateOne({ _id: ad._id }, { $inc: { availableQuantity: quantity } });
        if (accepted) await Offer.updateOne({ _id: offer._id }, { status: offer.status, open: true });
        throw err;
    }
};

const answerOffer = async (io, user, offerId, { action, price, quantity }) => {
    const party = await partyTo(user, offerId);
    const { offer, ad, side, other } = party;
    if (!TURN[offer.status]) throw new ApiError(409, `This offer was already ${offer.status}`);

    if (action === 'withdraw') {
        if (side !== 'buyer') throw new ApiError(403, 'Only the buyer can withdraw an offer');
        const withdrawn = await moveOffer(offer, { status: 'withdrawn', open: false });
        await notify(io, other, { type: 'offer', link: OFFERS_PAGE, text: `${user.name} withdrew the offer for ${ad.cropName}` });
        return { offer: withdrawn };
    }

    if (TURN[offer.status] !== side) throw new ApiError(409, `Waiting for the ${TURN[offer.status]} to answer`);
    if (action === 'accept') return accept(io, user, party);

    if (action === 'reject') {
        const rejected = await moveOffer(offer, { status: 'rejected', open: false });
        await notify(io, other, { type: 'offer', link: OFFERS_PAGE, text: `${user.name} declined ${terms(offer)} for ${ad.cropName}` });
        return { offer: rejected };
    }

    const nextQuantity = quantity || offer.quantity;
    if (nextQuantity > ad.availableQuantity) throw new ApiError(400, `Only ${ad.availableQuantity} kg is available`);
    const countered = await moveOffer(offer, {
        $set: { offerPrice: price, quantity: nextQuantity, status: side === 'farmer' ? 'countered' : 'pending' },
        $push: { history: { by: side, price, quantity: nextQuantity, at: new Date() } }
    });
    await notify(io, other, { type: 'offer', link: OFFERS_PAGE, text: `${user.name} suggested ${terms(countered)} for ${ad.cropName}` });
    return { offer: countered };
};

/** Which side may move an order from one state to the next. */
const ORDER_MOVES = {
    dispatched: { from: ['confirmed'], by: 'farmer' },
    delivered: { from: ['dispatched'], by: 'buyer' },
    cancelled: { from: ['confirmed'], by: 'either' }
};

const moveOrder = async (io, user, orderId, status) => {
    const order = await Order.findById(orderId);
    const side = (order?.farmerId.equals(user._id) && 'farmer') || (order?.buyerId.equals(user._id) && 'buyer');
    if (!side) throw new ApiError(404, 'Order not found');
    const move = ORDER_MOVES[status];
    if (move.by !== 'either' && move.by !== side) throw new ApiError(403, `Only the ${move.by} can mark an order as ${status}`);
    if (status === 'cancelled' && order.paymentStatus === 'paid') throw new ApiError(409, 'A paid order cannot be cancelled here');

    const moved = await Order.findOneAndUpdate(
        { _id: order._id, status: { $in: move.from }, ...(status === 'cancelled' && { paymentStatus: 'unpaid' }) },
        { status },
        { returnDocument: 'after' }
    );
    if (!moved) throw new ApiError(409, `This order is already ${order.status}`);
    // Only the request that changed the status gets here, so stock goes back exactly once.
    if (status === 'cancelled') {
        await Advertisement.updateOne({ _id: order.adId }, { $inc: { availableQuantity: order.quantity } });
    }
    await notify(io, side === 'farmer' ? order.buyerId : order.farmerId, {
        type: 'order', link: ORDERS_PAGE, text: `${user.name} marked the ${order.cropName} order as ${status}`
    });
    return moved;
};

module.exports = { createOffer, answerOffer, moveOrder, money, round2 };
