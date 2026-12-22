const { as, adBody, verifiedAd } = require('./helpers/api');

test('a buyer offers, the farmer accepts, and both see the result', async () => {
    const { farmer, ad } = await verifiedAd();
    const buyer = await as('buyer');
    const offer = (await buyer.post('/api/offers', { adId: ad._id, offerPrice: 55, quantity: 100 })).body.data;
    expect((await farmer.put(`/api/offers/${offer._id}/respond`, { action: 'accept' })).body.data.offer.status).toBe('accepted');
    expect((await buyer.get('/api/offers/my')).body.data[0].status).toBe('accepted');
    expect((await farmer.get('/api/offers/my')).body.data).toHaveLength(1);
});

test('offers must be positive and on a listing buyers can see', async () => {
    const { ad } = await verifiedAd();
    const [buyer, farmer] = [await as('buyer'), await as('farmer')];
    const hidden = (await farmer.post('/api/ads', adBody())).body.data;
    const offer = (adId, offerPrice) => buyer.post('/api/offers', { adId, offerPrice, quantity: 10 });
    expect((await offer(ad._id, -9)).status).toBe(400);
    expect((await offer(hidden._id, 50)).status).toBe(404);
    expect((await offer('64b000000000000000000000', 50)).status).toBe(404);
    expect((await offer({ $gt: '' }, 50)).status).toBe(400);
});

test('a buyer cannot read a rival\'s offers or contact details', async () => {
    const { farmer, rep, ad } = await verifiedAd();
    const [buyer, rival] = [await as('buyer'), await as('buyer')];
    await buyer.post('/api/offers', { adId: ad._id, offerPrice: 55, quantity: 100 });
    expect((await rival.get(`/api/offers/${ad._id}`)).body.data).toEqual([]);
    expect((await buyer.get(`/api/offers/${ad._id}`)).body.data).toHaveLength(1);
    expect((await farmer.get(`/api/offers/${ad._id}`)).body.data).toHaveLength(1);
    expect((await rep.get(`/api/offers/${ad._id}`)).status).toBe(403);
    expect((await (await as('farmer')).get(`/api/offers/${ad._id}`)).status).toBe(403);
});

test('an answered offer cannot be flipped, and only the owner can answer', async () => {
    const { farmer, ad } = await verifiedAd();
    const buyer = await as('buyer');
    const offer = (await buyer.post('/api/offers', { adId: ad._id, offerPrice: 55, quantity: 100 })).body.data;
    const respond = (who, action) => who.put(`/api/offers/${offer._id}/respond`, { action });
    expect((await respond(await as('farmer'), 'accept')).status).toBe(403);
    expect((await respond(farmer, 'maybe')).status).toBe(400);
    expect((await respond(farmer, 'accept')).status).toBe(200);
    expect((await respond(farmer, 'reject')).status).toBe(409);
});

test('a double click creates one offer', async () => {
    const { ad } = await verifiedAd();
    const buyer = await as('buyer');
    const results = await Promise.all([1, 2, 3].map(() => buyer.post('/api/offers', { adId: ad._id, offerPrice: 55, quantity: 100 })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
});
