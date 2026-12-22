const { app, request } = require('./helpers/api');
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

test('every answer has a request id', async () => {
    const ids = await Promise.all([1, 2].map(async () => (await request(app).get('/api/health')).headers['x-request-id']));
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(ids[0]).not.toBe(ids[1]);
});

test('metrics need their own token and group requests by route', async () => {
    const get = (token) => request(app).get('/metrics').set('Authorization', `Bearer ${token}`);
    expect((await get('anything')).status).toBe(404);
    process.env.METRICS_TOKEN = 'secret-for-metrics';
    try {
        expect((await get('wrong')).status).toBe(404);
        await request(app).get('/api/images/64b000000000000000000000');
        const res = await get('secret-for-metrics');
        expect(res.status).toBe(200);
        expect(res.text).toMatch(/http_request_duration_seconds_count\{method="GET",route="\/api\/images\/:id",status="404"\} 1/);
        expect(res.text).toContain('chat_connections 0');
    } finally {
        delete process.env.METRICS_TOKEN;
    }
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
