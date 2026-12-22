const { app, request, as, adBody, verifiedAd } = require('./helpers/api');

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);

const postWithPhoto = (farmer, content, options) => {
    const req = request(app).post('/api/ads').set('Authorization', `Bearer ${farmer.token}`);
    Object.entries(adBody()).forEach(([k, v]) => req.field(k, String(v)));
    return req.attach('images', content, options);
};

describe('posting a listing', () => {
    test('works for a farmer and starts unverified', async () => {
        const res = await (await as('farmer')).post('/api/ads', adBody());
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({ isVerified: false, farmLocation: { state: 'Haryana' } });
    });

    test('is refused for buyers and representatives', async () => {
        for (const role of ['buyer', 'representative']) {
            expect((await (await as(role)).post('/api/ads', adBody())).status).toBe(403);
        }
    });

    test.each([['quantity', -5], ['quantity', 0], ['pricePerKg', -1], ['harvestTime', 'soon'], ['cropName', ' ']])(
        'rejects %s = %p', async (field, value) => {
            expect((await (await as('farmer')).post('/api/ads', adBody({ [field]: value }))).status).toBe(400);
        }
    );
});

describe('photos', () => {
    test('are stored in the database and served with their real type', async () => {
        const res = await postWithPhoto(await as('farmer'), PNG, { filename: 'rice.png', contentType: 'image/png' });
        expect(res.status).toBe(201);
        const photo = await request(app).get(res.body.data.images[0]);
        expect(photo.status).toBe(200);
        expect(photo.headers['content-type']).toBe('image/png');
        expect(photo.headers['x-content-type-options']).toBe('nosniff');
        expect(photo.body.equals(PNG)).toBe(true);
    });

    test('a web page renamed to .png is refused', async () => {
        const res = await postWithPhoto(await as('farmer'), Buffer.from('<script>alert(1)</script>'), { filename: 'x.png', contentType: 'image/png' });
        expect(res.status).toBe(400);
    });

    test('files over 5 MB are refused with a clear message', async () => {
        const res = await postWithPhoto(await as('farmer'), Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]), { filename: 'big.png' });
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/5 MB/);
    });

    test('an unknown photo is a 404', async () => {
        expect((await request(app).get('/api/images/64b000000000000000000000')).status).toBe(404);
    });
});

describe('who can see a listing', () => {
    test('an unverified listing is visible to its farmer and representatives only', async () => {
        const [farmer, other, buyer, rep] = [await as('farmer'), await as('farmer'), await as('buyer'), await as('representative')];
        const { _id } = (await farmer.post('/api/ads', adBody())).body.data;
        expect((await farmer.get(`/api/ads/${_id}`)).status).toBe(200);
        expect((await rep.get(`/api/ads/${_id}`)).status).toBe(200);
        expect((await buyer.get(`/api/ads/${_id}`)).status).toBe(404);
        expect((await other.get(`/api/ads/${_id}`)).status).toBe(404);
        expect((await buyer.get('/api/ads')).body.data).toHaveLength(0);
    });

    test('a verified listing reaches buyers without anyone\'s email', async () => {
        const { ad } = await verifiedAd();
        const buyer = await as('buyer');
        const list = await buyer.get('/api/ads');
        expect(list.body.data).toHaveLength(1);
        expect(JSON.stringify(list.body)).not.toContain('@example.com');
        expect((await buyer.get(`/api/ads/${ad._id}`)).status).toBe(200);
    });

    test('a malformed id is a 400, not a 500', async () => {
        const res = await (await as('buyer')).get('/api/ads/zzz');
        expect(res.status).toBe(400);
        expect(res.body.message).toBe('Invalid listing id');
    });
});

describe('verifying', () => {
    test('is for representatives, and only once', async () => {
        const { ad, rep, farmer } = await verifiedAd();
        expect((await farmer.put(`/api/ads/${ad._id}/verify`)).status).toBe(403);
        expect((await rep.put(`/api/ads/${ad._id}/verify`)).status).toBe(409);
        expect((await rep.put('/api/ads/64b000000000000000000000/verify')).status).toBe(404);
    });
});
