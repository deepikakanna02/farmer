const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { app, request, as } = require('./helpers/api');

jest.mock('../utils/emailService', () => ({ sendPasswordResetEmail: jest.fn().mockResolvedValue(), canSendEmail: jest.fn(() => true) }));
const { sendPasswordResetEmail, canSendEmail } = require('../utils/emailService');

const post = (path, body) => request(app).post(path).send(body);
const person = { name: 'Asha', email: 'asha@example.com', password: 'password123', role: 'farmer' };

describe('sign up', () => {
    test('creates the account, returns a token and never returns the password', async () => {
        const res = await post('/api/auth/register', person);
        expect(res.status).toBe(201);
        expect(res.body.data.token).toEqual(expect.any(String));
        expect(JSON.stringify(res.body)).not.toContain('password123');
        expect((await User.findOne({ email: person.email })).password).not.toBe('password123');
    });

    test.each([
        ['a one-character password', { password: '1' }],
        ['a password bcrypt would cut short', { password: 'x'.repeat(73) }],
        ['an invalid email', { email: 'nope' }],
        ['an unknown role', { role: 'admin' }],
        ['a missing name', { name: '  ' }]
    ])('rejects %s', async (_, change) => {
        expect((await post('/api/auth/register', { ...person, ...change })).status).toBe(400);
    });

    test('treats emails that differ only in case as the same account', async () => {
        await post('/api/auth/register', person);
        expect((await post('/api/auth/register', { ...person, email: 'ASHA@Example.com' })).status).toBe(409);
    });

    describe('as a representative', () => {
        const rep = { ...person, role: 'representative' };
        afterEach(() => { delete process.env.REP_INVITE_CODE; process.env.NODE_ENV = 'test'; });

        test('needs the invite code when one is set', async () => {
            process.env.REP_INVITE_CODE = 'field-team';
            expect((await post('/api/auth/register', rep)).status).toBe(403);
            expect((await post('/api/auth/register', { ...rep, inviteCode: 'wrong' })).status).toBe(403);
            expect((await post('/api/auth/register', { ...rep, inviteCode: 'field-team' })).status).toBe(201);
        });

        test('is closed in production when no code was configured', async () => {
            process.env.NODE_ENV = 'production';
            expect((await post('/api/auth/register', { ...rep, inviteCode: '' })).status).toBe(403);
        });
    });
});

describe('login', () => {
    beforeEach(() => post('/api/auth/register', person));

    test('works whatever the letter case of the email', async () => {
        expect((await post('/api/auth/login', { email: 'Asha@EXAMPLE.com', password: 'password123' })).status).toBe(200);
    });

    test('still works for old accounts stored with capital letters', async () => {
        await User.create({ ...person, email: 'Old.User@Example.com' });
        expect((await post('/api/auth/login', { email: 'Old.User@Example.com', password: 'password123' })).status).toBe(200);
    });

    test('gives the same answer for a wrong password and an unknown email', async () => {
        const wrong = await post('/api/auth/login', { email: person.email, password: 'wrong-password' });
        const unknown = await post('/api/auth/login', { email: 'nobody@example.com', password: 'password123' });
        expect([wrong.status, unknown.status]).toEqual([401, 401]);
        expect(wrong.body.message).toBe(unknown.body.message);
    });

    test('rejects query operators in place of the email (NoSQL injection)', async () => {
        expect((await post('/api/auth/login', { email: { $gt: '' }, password: 'password123' })).status).toBe(400);
    });
});

describe('tokens', () => {
    test('a token signed with the old default secret is refused', async () => {
        const { id } = await as('representative');
        const forged = jwt.sign({ id }, 'secretkey');
        expect((await request(app).get('/api/ads').set('Authorization', `Bearer ${forged}`)).status).toBe(401);
    });

    test('a missing token, a broken token and a deleted user are refused', async () => {
        const farmer = await as('farmer');
        expect((await request(app).get('/api/ads')).status).toBe(401);
        expect((await request(app).get('/api/ads').set('Authorization', 'Bearer nope')).status).toBe(401);
        await User.deleteOne({ _id: farmer.id });
        expect((await farmer.get('/api/ads')).status).toBe(401);
    });
});

describe('password reset', () => {
    const askForLink = async () => {
        sendPasswordResetEmail.mockClear();
        const res = await post('/api/auth/forgot-password', { email: person.email });
        return { res, token: sendPasswordResetEmail.mock.calls[0]?.[1] };
    };
    beforeEach(() => post('/api/auth/register', person));

    test('changes the password once, then the link stops working', async () => {
        const { token } = await askForLink();
        expect((await post(`/api/auth/reset-password/${token}`, { password: 'new-password' })).status).toBe(200);
        expect((await post(`/api/auth/reset-password/${token}`, { password: 'again-password' })).status).toBe(400);
        expect((await post('/api/auth/login', { email: person.email, password: 'new-password' })).status).toBe(200);
    });

    test('logs out devices that were signed in before', async () => {
        const user = await User.findOne({ email: person.email });
        const old = jwt.sign({ id: user._id, iat: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
        const get = () => request(app).get('/api/ads').set('Authorization', `Bearer ${old}`);
        expect((await get()).status).toBe(200);
        const { token } = await askForLink();
        await post(`/api/auth/reset-password/${token}`, { password: 'new-password' });
        expect((await get()).status).toBe(401);
    });

    test('sends one email, not many, when asked again and again', async () => {
        const first = await askForLink();
        const again = await askForLink();
        expect(again.res.body).toEqual(first.res.body);
        expect(sendPasswordResetEmail).not.toHaveBeenCalled();
        await User.updateOne({ email: person.email }, { resetPasswordExpires: new Date(Date.now() + 57 * 60 * 1000) });
        expect((await askForLink()).token).toBeTruthy();
    });

    test('an expired link is refused', async () => {
        const { token } = await askForLink();
        await User.updateOne({ email: person.email }, { resetPasswordExpires: new Date(Date.now() - 1) });
        expect((await post(`/api/auth/reset-password/${token}`, { password: 'new-password' })).status).toBe(400);
    });

    test('says so when the server cannot send email, the same for every address', async () => {
        for (const email of [person.email, 'nobody@example.com']) {
            canSendEmail.mockReturnValueOnce(false);
            const res = await post('/api/auth/forgot-password', { email });
            expect([res.status, res.body.message]).toEqual([503, expect.stringContaining('no email set up')]);
        }
    });

    test('gives the same answer for unknown emails and when the mail server is down', async () => {
        const { res } = await askForLink();
        await User.updateOne({ email: person.email }, { resetPasswordExpires: null });
        const unknown = await post('/api/auth/forgot-password', { email: 'nobody@example.com' });
        sendPasswordResetEmail.mockRejectedValueOnce(new Error('mail down'));
        const log = jest.spyOn(console, 'error').mockImplementation(() => {});
        const down = await post('/api/auth/forgot-password', { email: person.email });
        expect(log).toHaveBeenCalled();
        log.mockRestore();
        expect(unknown.body).toEqual(res.body);
        expect(down.body).toEqual(res.body);
    });
});
