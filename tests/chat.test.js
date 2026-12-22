const http = require('http');
const mongoose = require('mongoose');
const { io: connect } = require('socket.io-client');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const { upgradeOldDocuments } = require('../services/upgradeService');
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
        expect(list[0].lastMessage.text).toBe('Is it organic?');
        expect((await outsider.get('/api/chat')).body.data).toEqual([]);
    });
});

describe('long chats', () => {
    test('come in pages of 50, newest first, and only for the people in them', async () => {
        const [a, b, outsider] = [await as('buyer'), await as('farmer'), await as('buyer')];
        const id = (await a.post('/api/chat', { otherUserId: b.id })).body.data._id;
        await Message.insertMany(Array.from({ length: 120 }, (_, i) => ({ chatId: id, senderId: a.id, text: `m${i}` })));
        const first = (await b.get(`/api/chat/${id}`)).body.data;
        expect(first.messages).toHaveLength(50);
        expect([first.messages[0].text, first.messages[49].text, first.hasMore]).toEqual(['m70', 'm119', true]);
        const older = (before) => b.get(`/api/chat/${id}/messages?before=${before}`).then((r) => r.body.data);
        const second = await older(first.messages[0]._id);
        const third = await older(second.messages[0]._id);
        expect([second.messages[0].text, second.hasMore]).toEqual(['m20', true]);
        expect([third.messages.length, third.messages[0].text, third.hasMore]).toEqual([20, 'm0', false]);
        expect((await outsider.get(`/api/chat/${id}/messages`)).status).toBe(403);
        expect((await b.get(`/api/chat/${id}/messages?before=x`)).status).toBe(400);
    });

    test('from before messages had their own collection are copied once, and the originals stay', async () => {
        const [a, b] = [await as('buyer'), await as('farmer')];
        const old = ['first', 'second'].map((text) => ({
            _id: new mongoose.Types.ObjectId(), senderId: new mongoose.Types.ObjectId(a.id), text, timestamp: new Date('2026-01-01')
        }));
        const { insertedId: id } = await Chat.collection.insertOne({
            participants: [a.id, b.id].map((x) => new mongoose.Types.ObjectId(x)), messages: old, updatedAt: new Date('2026-01-01')
        });
        await upgradeOldDocuments();
        // As if the server had died after copying but before marking the chat as done.
        await Chat.collection.updateOne({ _id: id }, { $unset: { messagesMoved: 1 } });
        await upgradeOldDocuments();
        expect((await b.get(`/api/chat/${id}`)).body.data.messages.map((m) => m.text)).toEqual(['first', 'second']);
        expect((await b.get('/api/chat')).body.data[0].lastMessage.text).toBe('second');
        expect((await Chat.collection.findOne({ _id: id })).messages).toHaveLength(2);
        await a.post('/api/chat/message', { conversationId: id, text: 'third' });
        expect((await b.get(`/api/chat/${id}`)).body.data.messages).toHaveLength(3);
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
