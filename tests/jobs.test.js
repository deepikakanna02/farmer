const Job = require('../models/Job');
const { as } = require('./helpers/api');

const job = { title: 'Field agronomist', companyName: 'AgriCo', description: 'Soil tests', salary: 'Rs. 25,000 a month' };

test('a representative posts a job, a farmer applies, the representative decides', async () => {
    const [rep, farmer] = [await as('representative'), await as('farmer')];
    const posted = await rep.post('/api/jobs', job);
    // The page shows "Posted by <name>" straight away, so the name must come back with the new job.
    expect(posted.body.data.createdBy.name).toBe(rep.user.name);
    const id = posted.body.data._id;
    const application = (await farmer.post(`/api/jobs/${id}/apply`)).body.data;
    expect((await rep.get(`/api/jobs/${id}/applications`)).body.data[0].applicantId.name).toBe(farmer.user.name);
    expect((await rep.put(`/api/jobs/applications/${application._id}`, { status: 'accepted' })).status).toBe(200);
    expect((await farmer.get('/api/jobs/my-applications')).body.data[0].status).toBe('accepted');
    expect((await farmer.get(`/api/jobs/${id}`)).status).toBe(200);
    expect((await farmer.get('/api/jobs')).body.data).toHaveLength(1);
});

test('applying several times at once creates one application', async () => {
    const [rep, buyer] = [await as('representative'), await as('buyer')];
    const id = (await rep.post('/api/jobs', job)).body.data._id;
    const results = await Promise.all([1, 2, 3].map(() => buyer.post(`/api/jobs/${id}/apply`)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
});

test('only the person who posted a job sees and changes its applications', async () => {
    const [rep, other, farmer] = [await as('representative'), await as('representative'), await as('farmer')];
    const id = (await rep.post('/api/jobs', job)).body.data._id;
    const application = (await farmer.post(`/api/jobs/${id}/apply`)).body.data;
    const url = `/api/jobs/applications/${application._id}`;
    expect((await other.get(`/api/jobs/${id}/applications`)).status).toBe(403);
    expect((await other.put(url, { status: 'accepted' })).status).toBe(403);
    expect((await rep.put(url, { status: 'hired' })).status).toBe(400);
    // This used to crash with a 500 once the job was gone.
    await Job.deleteOne({ _id: id });
    expect((await rep.put(url, { status: 'accepted' })).status).toBe(404);
});

test('missing jobs are 404 and roles are enforced', async () => {
    const [rep, farmer] = [await as('representative'), await as('farmer')];
    const missing = '/api/jobs/64b000000000000000000000';
    expect((await farmer.get(missing)).status).toBe(404);
    expect((await farmer.post(`${missing}/apply`)).status).toBe(404);
    expect((await farmer.post('/api/jobs', job)).status).toBe(403);
    expect((await rep.post(`${missing}/apply`)).status).toBe(403);
});
