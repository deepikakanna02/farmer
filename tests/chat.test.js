const http = require('http');
const mongoose = require('mongoose');
const { io: connect } = require('socket.io-client');
const Chat = require('../models/Chat');
const createSockets = require('../sockets');
const { app, as, verifiedAd } = require('./helpers/api');

describe('conversations', () => {
    test('opening the same chat twice, from either side or at once, gives one chat', async () => {
        const { farmer, ad } = await verifiedAd();
        const buyer = await as('buyer');
        const open = (who, other) => who.post('/api/chat', { otherUserId: other.id, adId: ad._id });
        const results = await Promise.all([open(buyer, farmer), open(buyer, farmer), open(farmer, buyer)]);
        expect(new Set(results.map((r) => r.body.data._id)).size).toBe(1);
        expect(results[0].body.data.buyerId).toBe(buyer.id);
        expect(await Chat.countDocuments()).toBe(1);
    });

    test('a general chat is separate from a chat about a listing', async () => {
        const { farmer, ad } = await verifiedAd();
        const buyer = await as('buyer');
        const about = await buyer.post('/api/chat', { otherUserId: farmer.id, adId: ad._id });
        const general = await buyer.post('/api/chat', { otherUserId: farmer.id });
        expect(general.body.data._id).not.toBe(about.body.data._id);
    });

    test('finds chats made before the key field existed', async () => {
        const [a, b] = [await as('buyer'), await as('farmer')];
        const old = await Chat.create({ participants: [a.id, b.id], adId: null });
        expect((await b.post('/api/chat', { otherUserId: a.id })).body.data._id).toBe(String(old._id));
    });

    test('refuses a chat with yourself, with nobody, or about a missing listing', async () => {
        const [a, b] = [await as('buyer'), await as('farmer')];
        const ghost = '64b000000000000000000000';
        expect((await a.post('/api/chat', { otherUserId: a.id })).status).toBe(400);
        expect((await a.post('/api/chat', { otherUserId: ghost })).status).toBe(404);
        expect((await a.post('/api/chat', { otherUserId: b.id, adId: ghost })).status).toBe(404);
    });

    test('only the two people in a chat can read it or write to it', async () => {
        const [a, b, outsider] = [await as('buyer'), await as('farmer'), await as('buyer')];
        const id = (await a.post('/api/chat', { otherUserId: b.id })).body.data._id;
        const send = (who, text) => who.post('/api/chat/message', { conversationId: id, text });
        expect((await send(a, 'Is it organic?')).status).toBe(201);
        expect((await send(a, '   ')).status).toBe(400);
        expect((await send(a, 'x'.repeat(2001))).status).toBe(400);
        expect((await send(outsider, 'hi')).status).toBe(403);
        expect((await outsider.get(`/api/chat/${id}`)).status).toBe(403);
        expect((await b.get(`/api/chat/${id}`)).body.data.messages[0].text).toBe('Is it organic?');
        const list = (await b.get('/api/chat')).body.data;
        expect(list[0].messages[0].text).toBe('Is it organic?');
        expect((await outsider.get('/api/chat')).body.data).toEqual([]);
    });
});

describe('sockets', () => {
    let server;
    let url;
    const open = [];

    beforeAll(async () => {
        server = http.createServer(app);
        app.set('socketio', createSockets(server));
        await new Promise((resolve) => { server.listen(0, resolve); });
        url = `http://localhost:${server.address().port}`;
    });
    afterEach(() => { open.splice(0).forEach((s) => s.close()); });
    afterAll(async () => {
        await app.get('socketio').close();
        app.set('socketio', undefined);
    });

    const socketFor = (token) => new Promise((resolve, reject) => {
        const socket = connect(url, { auth: { token }, transports: ['websocket'], reconnection: false });
        open.push(socket);
        socket.on('connect', () => resolve(socket));
        socket.on('connect_error', reject);
    });
    const ask = (socket, event, data) => socket.timeout(3000).emitWithAck(event, data);

    const setUp = async () => {
        const [a, b] = [await as('buyer'), await as('farmer')];
        const id = (await a.post('/api/chat', { otherUserId: b.id })).body.data._id;
        return { a, b, id };
    };

    test('a connection without a valid token is refused', async () => {
        await expect(socketFor(undefined)).rejects.toThrow('Please log in');
        await expect(socketFor('forged')).rejects.toThrow(/session has expired/);
    });

    test('an outsider cannot join a chat, listen to it or post to it', async () => {
        const { a, id } = await setUp();
        const spy = await socketFor((await as('buyer')).token);
        const heard = jest.fn();
        spy.on('receiveMessage', heard);
        expect(await ask(spy, 'joinChat', id)).toMatchObject({ ok: false });
        expect(await ask(spy, 'sendMessage', { conversationId: id, text: 'hi' })).toMatchObject({ ok: false });
        await a.post('/api/chat/message', { conversationId: id, text: 'private' });
        await new Promise((r) => { setTimeout(r, 100); });
        expect(heard).not.toHaveBeenCalled();
    });

    test('messages arrive live, are saved, and carry the real sender', async () => {
        const { a, b, id } = await setUp();
        const [sa, sb] = [await socketFor(a.token), await socketFor(b.token)];
        await Promise.all([ask(sa, 'joinChat', id), ask(sb, 'joinChat', id)]);
        const arrived = new Promise((resolve) => { sb.on('receiveMessage', resolve); });
        // The payload claims to be from b; the server must ignore that.
        const ack = await ask(sa, 'sendMessage', { conversationId: id, text: 'Hello', senderId: b.id });
        expect(ack.ok).toBe(true);
        expect(await arrived).toMatchObject({ text: 'Hello', conversationId: id, senderId: { _id: a.id, name: a.user.name } });
        expect((await b.get(`/api/chat/${id}`)).body.data.messages).toHaveLength(1);
    });

    test('bad payloads get an error, not a crash', async () => {
        const { a, id } = await setUp();
        const socket = await socketFor(a.token);
        expect(await ask(socket, 'joinChat', { $gt: '' })).toMatchObject({ ok: false, message: 'Invalid conversation id' });
        expect(await ask(socket, 'sendMessage', null)).toMatchObject({ ok: false });
        socket.emit('sendMessage', 'no ack');
        expect(await ask(socket, 'joinChat', String(new mongoose.Types.ObjectId()))).toMatchObject({ ok: false, message: 'Chat not found' });
        expect(await ask(socket, 'joinChat', id)).toEqual({ ok: true });
        expect(await ask(socket, 'leaveChat', id)).toEqual({ ok: true });
    });
});
