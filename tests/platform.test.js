const crypto = require('crypto');
const { app, request, as } = require('./helpers/api');
const { assertEnv, env } = require('../config/env');

test('health reports the database', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'healthy', db: true });
});

test('unknown routes are 404 and broken JSON is 400', async () => {
    expect((await request(app).get('/api/nope')).status).toBe(404);
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not valid JSON/);
});

test('only our own site may call the API from a browser', async () => {
    const allowed = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    const other = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
});

test('login attempts are limited per visitor', async () => {
    process.env.TEST_RATE_LIMIT = 'on';
    const attempt = (ip) => request(app).post('/api/auth/login').set('X-Forwarded-For', ip)
        .send({ email: 'a@example.com', password: 'wrong' });
    let last;
    for (let i = 0; i < 31; i += 1) last = await attempt('10.0.0.1');
    const other = await attempt('10.0.0.2');
    delete process.env.TEST_RATE_LIMIT;
    expect(last.status).toBe(429);
    expect(other.status).toBe(401);
});

describe('start-up checks', () => {
    const saved = { ...process.env };
    afterEach(() => { process.env = { ...saved }; });

    test('name every missing setting', () => {
        delete process.env.JWT_SECRET;
        delete process.env.MONGO_URI;
        expect(assertEnv).toThrow(/MONGO_URI, JWT_SECRET/);
        expect(() => env.jwtSecret).toThrow(/JWT_SECRET/);
    });

    test('refuse a short secret in production', () => {
        process.env.NODE_ENV = 'production';
        process.env.JWT_SECRET = 'short';
        expect(assertEnv).toThrow(/32 characters/);
    });
});

describe('payments', () => {
    afterEach(() => { delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET; });
    const verify = (user, signature) => user.post('/api/payments/verify-payment', { order_id: 'o', payment_id: 'p', signature });

    test('say so when they are switched off', async () => {
        expect((await (await as('buyer')).post('/api/payments/create-order', { amount: 10 })).status).toBe(503);
    });

    test('accept only a correct signature', async () => {
        process.env.RAZORPAY_KEY_ID = 'id';
        process.env.RAZORPAY_KEY_SECRET = 'secret';
        const buyer = await as('buyer');
        const good = crypto.createHmac('sha256', 'secret').update('o|p').digest('hex');
        expect((await verify(buyer, good)).status).toBe(200);
        expect((await verify(buyer, good.replace(/^./, (c) => (c === '0' ? '1' : '0')))).status).toBe(400);
        expect((await verify(buyer, 'abc')).status).toBe(400);
    });
});
