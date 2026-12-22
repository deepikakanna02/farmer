const crypto = require('crypto');
const Advertisement = require('../models/Advertisement');
const Order = require('../models/Order');
const { as, verifiedAd, confirmedOrder } = require('./helpers/api');

const mockCreate = jest.fn();
jest.mock('razorpay', () => jest.fn(() => ({ orders: { create: mockCreate } })));

const answer = (who, offer, body) => who.put(`/api/offers/${offer._id}/respond`, body);
const stock = async (ad) => (await Advertisement.findById(ad._id)).availableQuantity;

describe('negotiation', () => {
    const start = async () => {
        const setup = await verifiedAd();
        const buyer = await as('buyer');
        const offer = (await buyer.post('/api/offers', { adId: setup.ad._id, offerPrice: 50, quantity: 200 })).body.data;
        return { ...setup, buyer, offer };
    };

    test('goes back and forth, one side at a time, and ends in an order', async () => {
        const { farmer, buyer, ad, offer } = await start();
        expect((await answer(buyer, offer, { action: 'accept' })).status).toBe(409);
        expect((await answer(farmer, offer, { action: 'counter', price: 58 })).body.data.offer).toMatchObject({ status: 'countered', offerPrice: 58, quantity: 200 });
        expect((await answer(farmer, offer, { action: 'accept' })).status).toBe(409);
        await answer(buyer, offer, { action: 'counter', price: 55, quantity: 300 });
        const { order, offer: done } = (await answer(farmer, offer, { action: 'accept' })).body.data;
        expect(order).toMatchObject({ quantity: 300, pricePerKg: 55, total: 16500, status: 'confirmed', cropName: 'Basmati rice' });
        expect(done.history.map((h) => [h.by, h.price])).toEqual([['buyer', 50], ['farmer', 58], ['buyer', 55]]);
        expect(await stock(ad)).toBe(200);
    });

    test('a buyer can withdraw and offer again; a stranger can do nothing', async () => {
        const { farmer, buyer, ad, offer } = await start();
        expect((await answer(await as('buyer'), offer, { action: 'accept' })).status).toBe(403);
        expect((await answer(farmer, offer, { action: 'withdraw' })).status).toBe(403);
        expect((await answer(buyer, offer, { action: 'withdraw' })).body.data.offer.status).toBe('withdrawn');
        expect((await answer(farmer, offer, { action: 'accept' })).status).toBe(409);
        expect((await buyer.post('/api/offers', { adId: ad._id, offerPrice: 52, quantity: 10 })).status).toBe(201);
    });

    test('checks the price of a counter-offer and the stock behind every offer', async () => {
        const { farmer, buyer, offer, ad } = await start();
        expect((await answer(farmer, offer, { action: 'counter' })).status).toBe(400);
        expect((await answer(farmer, offer, { action: 'counter', price: 58, quantity: 501 })).status).toBe(400);
        await answer(buyer, offer, { action: 'withdraw' });
        const tooMuch = await buyer.post('/api/offers', { adId: ad._id, offerPrice: 50, quantity: 501 });
        expect(tooMuch.body.message).toBe('Only 500 kg is available');
    });
});

describe('stock', () => {
    test('is never oversold when many offers are accepted at the same moment', async () => {
        const { farmer, ad } = await verifiedAd();
        // Ten buyers want 100 kg each; there are 500 kg.
        const offers = [];
        for (let i = 0; i < 10; i += 1) {
            offers.push((await (await as('buyer')).post('/api/offers', { adId: ad._id, offerPrice: 50, quantity: 100 })).body.data);
        }
        const results = await Promise.all(offers.map((offer) => answer(farmer, offer, { action: 'accept' })));
        expect(results.filter((r) => r.status === 200)).toHaveLength(5);
        expect(results.filter((r) => r.status === 409)).toHaveLength(5);
        expect(await stock(ad)).toBe(0);
        expect(await Order.countDocuments()).toBe(5);
    });

    test('accepting one offer several times at once makes one order and takes stock once', async () => {
        const { farmer, ad } = await verifiedAd();
        const offer = (await (await as('buyer')).post('/api/offers', { adId: ad._id, offerPrice: 50, quantity: 100 })).body.data;
        const results = await Promise.all([1, 2, 3, 4].map(() => answer(farmer, offer, { action: 'accept' })));
        expect(results.filter((r) => r.status === 200)).toHaveLength(1);
        expect(await stock(ad)).toBe(400);
        expect(await Order.countDocuments()).toBe(1);
    });

    test('goes back, and the offer reopens, when the order cannot be saved', async () => {
        const { farmer, ad } = await verifiedAd();
        const buyer = await as('buyer');
        const offer = (await buyer.post('/api/offers', { adId: ad._id, offerPrice: 50, quantity: 100 })).body.data;
        const log = jest.spyOn(console, 'error').mockImplementation(() => {});
        const failure = jest.spyOn(Order, 'create').mockRejectedValueOnce(new Error('disk full'));
        expect((await answer(farmer, offer, { action: 'accept' })).status).toBe(500);
        failure.mockRestore();
        log.mockRestore();
        expect(await stock(ad)).toBe(500);
        expect((await answer(farmer, offer, { action: 'accept' })).status).toBe(200);
    });
});

describe('orders', () => {
    const move = (who, order, status) => who.put(`/api/orders/${order._id}/status`, { status });

    test('the farmer dispatches, the buyer confirms delivery, in that order', async () => {
        const { farmer, buyer, order } = await confirmedOrder();
        expect((await move(buyer, order, 'delivered')).status).toBe(409);
        expect((await move(buyer, order, 'dispatched')).status).toBe(403);
        expect((await move(farmer, order, 'dispatched')).status).toBe(200);
        expect((await move(farmer, order, 'cancelled')).status).toBe(409);
        expect((await move(buyer, order, 'delivered')).status).toBe(200);
        expect((await buyer.get('/api/orders')).body.data[0].status).toBe('delivered');
    });

    test('cancelling returns the stock exactly once', async () => {
        const { farmer, buyer, ad, order } = await confirmedOrder();
        expect(await stock(ad)).toBe(400);
        const results = await Promise.all([move(farmer, order, 'cancelled'), move(buyer, order, 'cancelled')]);
        expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
        expect(await stock(ad)).toBe(500);
    });

    test('are private to the two people in them', async () => {
        const { order, farmer } = await confirmedOrder();
        const other = await as('buyer');
        expect((await move(other, order, 'cancelled')).status).toBe(404);
        expect((await other.get('/api/orders')).body.data).toEqual([]);
        // The farmer gets the buyer's contact details now that there is an order.
        expect((await farmer.get('/api/orders')).body.data[0].buyerId.email).toMatch(/@example.com/);
        expect((await (await as('representative')).get('/api/orders')).status).toBe(403);
    });
});

describe('payments', () => {
    beforeEach(() => {
        Object.assign(process.env, { RAZORPAY_KEY_ID: 'key', RAZORPAY_KEY_SECRET: 'secret' });
        mockCreate.mockReset().mockImplementation(async ({ amount, currency }) => ({ id: 'rzp_1', amount, currency }));
    });
    afterEach(() => { delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET; });

    const sign = (id) => crypto.createHmac('sha256', 'secret').update(`${id}|pay_1`).digest('hex');
    const verify = (buyer, order, signature) => buyer.post(`/api/payments/orders/${order._id}/verify`, { paymentId: 'pay_1', signature });

    test('charge the order total in whole paise, whatever the browser sends', async () => {
        const { buyer, order } = await confirmedOrder({ quantity: 3, price: 45.1 });
        const res = await buyer.post(`/api/payments/orders/${order._id}`, { amount: 1 });
        expect(res.status).toBe(201);
        expect(mockCreate.mock.calls[0][0].amount).toBe(13530);
        expect(JSON.stringify(res.body)).not.toContain('secret');
    });

    test('mark the order paid only for a signature made for this order', async () => {
        const { buyer, farmer, order } = await confirmedOrder();
        expect((await verify(buyer, order, sign('rzp_1'))).status).toBe(404);
        await buyer.post(`/api/payments/orders/${order._id}`);
        expect((await verify(buyer, order, sign('rzp_cheaper'))).status).toBe(400);
        expect((await verify(buyer, order, 'abc')).status).toBe(400);
        expect((await verify(buyer, order, sign('rzp_1'))).status).toBe(200);
        expect((await buyer.get('/api/orders')).body.data[0].paymentStatus).toBe('paid');
        expect((await buyer.post(`/api/payments/orders/${order._id}`)).status).toBe(409);
        expect((await farmer.put(`/api/orders/${order._id}/status`, { status: 'cancelled' })).status).toBe(409);
    });

    test('say so when Razorpay refuses, for example because of a wrong key', async () => {
        const { buyer, order } = await confirmedOrder();
        mockCreate.mockRejectedValue({ statusCode: 401, error: { description: 'Authentication failed' } });
        const log = jest.spyOn(console, 'error').mockImplementation(() => {});
        const res = await buyer.post(`/api/payments/orders/${order._id}`);
        expect([res.status, res.body.message]).toEqual([502, expect.stringContaining('payment service')]);
        expect(log).toHaveBeenCalledWith(expect.any(String), 'Authentication failed');
        log.mockRestore();
    });

    test('are for the buyer of the order, and can be switched off', async () => {
        const { buyer, farmer, order } = await confirmedOrder();
        expect((await (await as('buyer')).post(`/api/payments/orders/${order._id}`)).status).toBe(404);
        expect((await farmer.post(`/api/payments/orders/${order._id}`)).status).toBe(403);
        expect((await buyer.get('/api/payments/config')).body.data).toEqual({ enabled: true, test: false });
        process.env.RAZORPAY_KEY_ID = 'rzp_test_1';
        expect((await buyer.get('/api/payments/config')).body.data).toEqual({ enabled: true, test: true });
        delete process.env.RAZORPAY_KEY_ID;
        expect((await buyer.get('/api/payments/config')).body.data).toEqual({ enabled: false, test: false });
        expect((await buyer.post(`/api/payments/orders/${order._id}`)).status).toBe(503);
    });
});
