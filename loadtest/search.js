/**
 * Market page with many listings: the original query against today's, through the real API.
 *   npm run loadtest:search
 * Uses its own database (farmtrade_load), which is dropped before and after.
 */
const http = require('http');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

process.env.JWT_SECRET ??= 'load-test-secret-load-test-secret-load';
process.env.NODE_ENV = 'test';
const app = require('../app');
const User = require('../models/User');
const Advertisement = require('../models/Advertisement');

const LISTINGS = 20000;
const CROPS = ['Tomato', 'Red onion', 'Basmati rice', 'Wheat', 'Potato', 'Turmeric', 'Banana', 'Groundnut', 'Green chilli', 'Alphonso mango'];
const PLACES = [['Lasalgaon', 'Nashik', 'Maharashtra'], ['Khanna', 'Ludhiana', 'Punjab'], ['Kurnool', 'Kurnool', 'Andhra Pradesh'], ['Hansi', 'Hisar', 'Haryana'], ['Kolar', 'Kolar', 'Karnataka']];

const measure = async (work, times) => {
    const took = [];
    let result;
    for (let i = 0; i < times; i += 1) {
        const start = performance.now();
        result = await work();
        took.push(performance.now() - start);
    }
    took.sort((a, b) => a - b);
    return { p50: Number(took[Math.floor(times * 0.5)].toFixed(1)), p95: Number(took[Math.floor(times * 0.95)].toFixed(1)), result };
};

const run = async () => {
    await mongoose.connect('mongodb://localhost:27017/farmtrade_load');
    await mongoose.connection.dropDatabase();
    await Promise.all([User.init(), Advertisement.init()]);
    const [farmer, buyer] = await User.insertMany(['farmer', 'buyer'].map((role) => ({ name: role, email: `${role}@example.com`, password: 'not-a-login', role })));
    for (let i = 0; i < LISTINGS; i += 2000) {
        await Advertisement.insertMany(Array.from({ length: 2000 }, (_, n) => {
            const k = i + n;
            const cropName = CROPS[k % CROPS.length];
            const [village, district, state] = PLACES[(k * 7 + Math.floor(k / 10)) % PLACES.length];
            return {
                cropName, quantity: 500, availableQuantity: 500, pricePerKg: 10 + (k * 13) % 190, harvestTime: new Date(), description: 'Sorted and packed in crates, ready to load.',
                farmLocation: { village, district, state }, farmerId: farmer._id, isVerified: k % 11 !== 0, createdAt: new Date(Date.now() - k * 60000),
                keywords: Advertisement.words(`${cropName} ${village} ${district} ${state}`), crop: cropName.toLowerCase()
            };
        }));
    }

    const server = http.createServer(app);
    await new Promise((resolve) => { server.listen(0, () => resolve(null)); });
    const { port } = /** @type {import('net').AddressInfo} */ (server.address());
    const headers = { Authorization: `Bearer ${jwt.sign({ id: buyer._id }, process.env.JWT_SECRET)}` };
    const get = (query) => async () => {
        const body = await (await fetch(`http://localhost:${port}/api/ads${query}`, { headers })).text();
        return body.length;
    };
    const original = async () => JSON.stringify(await Advertisement.find({ isVerified: true }).populate('farmerId', 'name email').populate('verifiedBy', 'name email contactNumber')).length;

    const report = (name, { p50, p95, result }) => console.log(JSON.stringify({ name, p50ms: p50, p95ms: p95, responseKB: Math.round(result / 1024) }));
    console.log(`${LISTINGS} listings`);
    report('original market page: every verified listing', await measure(original, 6));
    const pages = { 'first page': '', 'search "tom"': '?q=tom', 'search "onion nashik", cheapest first': '?q=onion%20nashik&sort=price-low' };
    for (const [name, query] of Object.entries(pages)) report(`now, ${name}`, await measure(get(query), 60));
    await Advertisement.collection.dropIndexes();
    for (const [name, query] of Object.entries(pages)) report(`now without indexes, ${name}`, await measure(get(query), 25));

    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
};

run().catch((err) => { console.error(err); process.exit(1); });
