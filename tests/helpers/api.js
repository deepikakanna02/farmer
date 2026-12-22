const request = require('supertest');
const app = require('../../app');

let counter = 0;

/** Signs a user up through the real API and returns helpers that send their token. */
const as = async (role, extra = {}) => {
    counter += 1;
    const res = await request(app).post('/api/auth/register').send({
        name: `${role} ${counter}`, email: `${role}${counter}@example.com`, password: 'password123', role, ...extra
    });
    if (res.status !== 201) throw new Error(`Could not register: ${res.body.message}`);
    const { token, _id: id } = res.body.data;
    const send = (method) => (path, body) => {
        const req = request(app)[method](path).set('Authorization', `Bearer ${token}`);
        return body === undefined ? req : req.send(body);
    };
    return { id, token, user: res.body.data, get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), del: send('delete') };
};

const adBody = (overrides = {}) => ({
    cropName: 'Basmati rice', quantity: 500, pricePerKg: 60, harvestTime: '2027-01-15',
    village: 'Karnal', district: 'Karnal', state: 'Haryana', description: 'Aged, long grain.', ...overrides
});

/** A farmer, a representative, and one listing the representative has verified. */
const verifiedAd = async (overrides) => {
    const [farmer, rep] = [await as('farmer'), await as('representative')];
    const ad = (await farmer.post('/api/ads', adBody(overrides))).body.data;
    await rep.put(`/api/ads/${ad._id}/verify`);
    return { farmer, rep, ad };
};

/** A verified listing with an accepted offer, so an order exists. */
const confirmedOrder = async ({ quantity = 100, price = 55.5 } = {}) => {
    const setup = await verifiedAd();
    const buyer = await as('buyer');
    const offer = (await buyer.post('/api/offers', { adId: setup.ad._id, offerPrice: price, quantity })).body.data;
    const { order } = (await setup.farmer.put(`/api/offers/${offer._id}/respond`, { action: 'accept' })).body.data;
    return { ...setup, buyer, offer, order };
};

module.exports = { app, request, as, adBody, verifiedAd, confirmedOrder };
