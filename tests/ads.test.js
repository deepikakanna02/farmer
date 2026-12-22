const Advertisement = require('../models/Advertisement');
const { SORTS, STATUSES } = require('../controllers/adController');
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
        expect((await buyer.get('/api/ads')).body.data.items).toHaveLength(0);
    });

    test('a verified listing reaches buyers without anyone\'s email', async () => {
        const { ad } = await verifiedAd();
        const buyer = await as('buyer');
        const list = await buyer.get('/api/ads');
        expect(list.body.data.items).toHaveLength(1);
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

describe('search', () => {
    let buyer;
    const find = async (query) => (await buyer.get(`/api/ads?${query}`)).body.data;
    const crops = async (query) => (await find(query)).items.map((ad) => ad.cropName);

    beforeEach(async () => {
        const [farmer, rep] = [await as('farmer'), await as('representative')];
        buyer = await as('buyer');
        for (const [cropName, pricePerKg, state] of [['Tomato', 24, 'Maharashtra'], ['Red onion', 21, 'Maharashtra'], ['Basmati rice', 92, 'Haryana']]) {
            const ad = (await farmer.post('/api/ads', adBody({ cropName, pricePerKg, state }))).body.data;
            await rep.put(`/api/ads/${ad._id}/verify`);
        }
    });

    test('finds crops and places by the start of a word, in any letter case', async () => {
        expect(await crops('q=TOM')).toEqual(['Tomato']);
        expect(await crops('q=onion%20maha')).toEqual(['Red onion']);
        expect(await crops('q=mato')).toEqual([]);
        expect(await crops('q=.*')).toHaveLength(3);
        expect((await buyer.get('/api/ads?q[$ne]=x')).status).toBe(400);
    });

    test('filters by state and price, and sorts', async () => {
        expect(await crops('state=Haryana')).toEqual(['Basmati rice']);
        expect(await crops('minPrice=22&maxPrice=50')).toEqual(['Tomato']);
        expect(await crops('sort=price-low')).toEqual(['Red onion', 'Tomato', 'Basmati rice']);
        expect((await buyer.get('/api/ads?sort=random')).status).toBe(400);
        expect((await buyer.get('/api/ads/states')).body.data).toEqual(['Haryana', 'Maharashtra']);
    });

    test('returns pages of 12', async () => {
        const Advertisement = require('../models/Advertisement');
        const base = adBody();
        await Advertisement.create(Array.from({ length: 11 }, (_, i) => ({
            ...base, cropName: `Crop ${i}`, isVerified: true, farmerId: buyer.id,
            farmLocation: { village: 'V', district: 'D', state: 'S' }
        })));
        expect(await find('page=1')).toMatchObject({ total: 14, pages: 2, page: 1 });
        expect((await find('page=2')).items).toHaveLength(2);
    });
});

describe('managing a listing', () => {
    test('a farmer changes price and stock without losing the verification', async () => {
        const { farmer, ad } = await verifiedAd();
        const res = await farmer.patch(`/api/ads/${ad._id}`, { pricePerKg: 70, availableQuantity: 200 });
        expect(res.body.data).toMatchObject({ pricePerKg: 70, availableQuantity: 200, isVerified: true });
    });

    test('new wording has to be verified again', async () => {
        const { farmer, ad } = await verifiedAd();
        expect((await farmer.patch(`/api/ads/${ad._id}`, { description: 'Now organic!' })).body.data.isVerified).toBe(false);
    });

    test('closing a listing hides it from buyers', async () => {
        const { farmer, ad } = await verifiedAd();
        const buyer = await as('buyer');
        await farmer.patch(`/api/ads/${ad._id}`, { isActive: false });
        expect((await buyer.get(`/api/ads/${ad._id}`)).status).toBe(404);
        expect((await farmer.get('/api/ads?status=closed')).body.data.total).toBe(1);
    });

    test('only the owner can change it, and only the allowed fields', async () => {
        const { farmer, ad } = await verifiedAd();
        expect((await (await as('farmer')).patch(`/api/ads/${ad._id}`, { pricePerKg: 1 })).status).toBe(404);
        expect((await farmer.patch(`/api/ads/${ad._id}`, { isVerified: true })).status).toBe(400);
        expect((await farmer.patch(`/api/ads/${ad._id}`, { availableQuantity: -1 })).status).toBe(400);
    });

    test('a rejected listing carries the reason, and goes back in the queue once fixed', async () => {
        const [farmer, rep] = [await as('farmer'), await as('representative')];
        const { _id } = (await farmer.post('/api/ads', adBody())).body.data;
        expect((await rep.put(`/api/ads/${_id}/reject`, {})).status).toBe(400);
        await rep.put(`/api/ads/${_id}/reject`, { reason: 'Add the grade' });
        expect((await farmer.get(`/api/ads/${_id}`)).body.data.rejectionReason).toBe('Add the grade');
        expect((await rep.get('/api/ads?status=waiting')).body.data.total).toBe(0);
        await farmer.patch(`/api/ads/${_id}`, { description: 'Grade A, long grain.' });
        expect((await rep.get('/api/ads?status=waiting')).body.data.total).toBe(1);
        expect((await rep.put(`/api/ads/${_id}/verify`)).status).toBe(200);
    });
});

test('price insight compares with other verified listings of the same crop', async () => {
    const { ad } = await verifiedAd({ cropName: 'Tomato', pricePerKg: 30 });
    await verifiedAd({ cropName: 'tomato ', pricePerKg: 20 });
    await verifiedAd({ cropName: 'Tomato', pricePerKg: 25 });
    await (await as('farmer')).post('/api/ads', adBody({ cropName: 'Tomato', pricePerKg: 999 }));
    const buyer = await as('buyer');
    const { market } = (await buyer.get(`/api/ads/${ad._id}`)).body.data;
    expect(market).toEqual({ average: 22.5, lowest: 20, highest: 25, listings: 2 });
});

test('the market page reads its first page from an index, in every sort order', async () => {
    const { ad } = await verifiedAd();
    const fields = await Advertisement.findById(ad._id).select('+keywords +crop -_id').lean();
    await Advertisement.insertMany(Array.from({ length: 200 }, (_, i) => ({ ...fields, pricePerKg: 10 + i, createdAt: new Date(Date.now() - i * 1000) })));
    for (const sort of Object.values(SORTS)) {
        const { executionStats } = await Advertisement.find({ ...STATUSES.verified, availableQuantity: { $gt: 0 } }).sort(sort).limit(12).explain('executionStats');
        expect(executionStats.totalDocsExamined).toBeLessThan(30);
    }
});
