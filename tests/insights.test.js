const mongoose = require('mongoose');
const Advertisement = require('../models/Advertisement');
const Offer = require('../models/Offer');
const User = require('../models/User');
const { recentMonths, toSeries } = require('../services/statsService');
const { resetDemo, DEMO_PASSWORD } = require('../services/demoService');
const { upgradeOldDocuments } = require('../services/upgradeService');
const { app, request, as, adBody, verifiedAd, confirmedOrder } = require('./helpers/api');

const notes = async (who) => (await who.get('/api/notifications')).body.data;

describe('notifications', () => {
    test('tell each side what the other did, and can be marked read', async () => {
        const { farmer, buyer } = await confirmedOrder({ quantity: 100, price: 55 });
        const forFarmer = await notes(farmer);
        expect(forFarmer.items.map((n) => n.text)).toEqual([
            `${buyer.user.name} offered 100 kg at ₹55/kg for Basmati rice`,
            'Your Basmati rice listing is verified and buyers can see it'
        ]);
        expect((await notes(buyer)).items[0].text).toMatch(/accepted 100 kg/);
        expect(forFarmer.unread).toBe(2);
        await farmer.put('/api/notifications/read');
        expect((await notes(farmer)).unread).toBe(0);
        expect((await notes(buyer)).unread).toBe(1);
    });

    test('several unread messages in one chat are one notification', async () => {
        const [a, b] = [await as('buyer'), await as('farmer')];
        const conversationId = (await a.post('/api/chat', { otherUserId: b.id })).body.data._id;
        for (const text of ['Hello', 'Are you there?']) await a.post('/api/chat/message', { conversationId, text });
        expect((await notes(b)).items).toMatchObject([{ type: 'message', link: `/chat/${conversationId}` }]);
        expect((await notes(a)).items).toEqual([]);
    });
});

describe('stats', () => {
    test('months run in Indian time and include empty ones', () => {
        // 19:00 UTC on 31 December is already January in India.
        expect(recentMonths(new Date('2026-12-31T19:00:00Z'))).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01']);
    });

    test('add up a farmer\'s and a buyer\'s orders, without cancelled ones', async () => {
        const { farmer, buyer, order, ad } = await confirmedOrder({ quantity: 100, price: 50 });
        const second = (await buyer.post('/api/offers', { adId: ad._id, offerPrice: 40, quantity: 10 })).body.data;
        const cancelled = (await farmer.put(`/api/offers/${second._id}/respond`, { action: 'accept' })).body.data.order;
        await farmer.put(`/api/orders/${cancelled._id}/status`, { status: 'cancelled' });
        for (const who of [farmer, buyer]) {
            const stats = (await who.get('/api/stats')).body.data;
            expect(stats.totals).toEqual({ value: order.total, kg: 100, orders: 1 });
            expect(stats.byCrop).toEqual([{ label: 'Basmati rice', value: 5000, kg: 100 }]);
            expect(stats.byMonth).toHaveLength(6);
            expect(stats.series).toEqual([{ label: 'Basmati rice', values: [0, 0, 0, 0, 0, 5000] }]);
            expect(stats.byMonth[5]).toMatchObject({ value: 5000, count: 1 });
            expect(stats.offers).toEqual({ accepted: 2 });
        }
    });

    test('chart series keep the four biggest and add the rest up as Other', () => {
        const rows = [6, 5, 4, 3, 2, 1].map((value) => ({ _id: { month: '2026-01', label: `c${value}` }, value }));
        rows.push({ _id: { month: '2025-01', label: 'too old' }, value: 99 });
        expect(toSeries(['2026-01'], rows)).toEqual([
            ...[6, 5, 4, 3].map((v) => ({ label: `c${v}`, values: [v] })), { label: 'Other', values: [3] }
        ]);
        expect(toSeries(['2026-01'], rows.slice(0, 5))).toHaveLength(5);
    });

    test('show a representative what is waiting', async () => {
        const { rep, farmer } = await verifiedAd();
        await farmer.post('/api/ads', adBody());
        const { totals, byState } = (await rep.get('/api/stats')).body.data;
        expect(totals).toEqual({ waiting: 1, verified: 1, rejected: 0, verifiedByMe: 1 });
        expect(byState).toEqual([{ label: 'Haryana', value: 2 }]);
    });

    test('are empty, not broken, for a new account', async () => {
        const stats = (await (await as('buyer')).get('/api/stats')).body.data;
        expect(stats.totals).toEqual({ value: 0, kg: 0, orders: 0 });
    });
});

describe('demo', () => {
    afterEach(() => { delete process.env.DEMO_MODE; });
    const enter = (role) => request(app).post('/api/auth/demo').send({ role });

    test('is off unless switched on', async () => {
        await resetDemo();
        expect((await enter('farmer')).status).toBe(404);
    });

    test('opens a filled account for each role, and survives a rebuild', async () => {
        process.env.DEMO_MODE = 'on';
        const real = await as('farmer');
        await real.post('/api/ads', adBody());
        await resetDemo();
        const tokens = {};
        for (const role of ['farmer', 'buyer', 'representative']) {
            const res = await enter(role);
            expect(res.status).toBe(200);
            tokens[role] = res.body.data.token;
        }
        const get = (role, path) => request(app).get(path).set('Authorization', `Bearer ${tokens[role]}`);
        expect((await get('farmer', '/api/stats')).body.data.totals.orders).toBeGreaterThan(5);
        expect((await get('buyer', '/api/ads')).body.data.total).toBeGreaterThan(8);
        await resetDemo();
        // Same ids, so the old token still works. Real accounts are untouched.
        expect((await get('buyer', '/api/auth/me')).body.data.name).toBe('Ravi Traders');
        expect(await User.countDocuments({ isDemo: false })).toBe(1);
        expect(await Advertisement.countDocuments({ farmerId: real.id })).toBe(1);
    });

    test('accounts cannot be taken over through a password reset', async () => {
        await resetDemo();
        const email = 'demo.farmer@example.com';
        await request(app).post('/api/auth/forgot-password').send({ email });
        expect((await User.findOne({ email })).resetPasswordToken).toBeNull();
        expect((await request(app).post('/api/auth/login').send({ email, password: DEMO_PASSWORD })).status).toBe(200);
    });
});

test('documents from before this version are upgraded once', async () => {
    const [farmer, buyer] = [await as('farmer'), await as('buyer')];
    const oldId = (s) => new mongoose.Types.ObjectId(s);
    const { insertedId: adId } = await Advertisement.collection.insertOne({
        cropName: 'Old Wheat', quantity: 40, pricePerKg: 20, harvestTime: new Date(), description: 'x', images: [], isVerified: true,
        farmLocation: { village: 'V', district: 'D', state: 'S' }, farmerId: oldId(farmer.id), createdAt: new Date()
    });
    const old = { adId, buyerId: oldId(buyer.id), offerPrice: 18, status: 'pending', createdAt: new Date() };
    await Offer.collection.insertMany([{ ...old }, { ...old }]);
    expect(await upgradeOldDocuments()).toBe(3);
    expect(await upgradeOldDocuments()).toBe(0);
    expect((await buyer.get('/api/ads?q=whe')).body.data.items[0]).toMatchObject({ cropName: 'Old Wheat', availableQuantity: 40 });
    const offers = await Offer.find().lean();
    expect(offers.map((o) => o.open).sort()).toEqual([false, true]);
    expect(offers[0].quantity).toBe(40);
});
