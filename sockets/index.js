const mongoose = require('mongoose');
const { Server } = require('socket.io');
const { env } = require('../config/env');
const { userFromToken } = require('../middleware/auth');
const { chatFor, sendMessage } = require('../services/chatService');
const { userRoom } = require('../services/notificationService');
const { socketsOpen } = require('../utils/metrics');

/** Wraps a handler so the client always gets { ok } or { ok: false, message }, never a crash. */
const reply = (handler) => async (payload, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    try {
        respond({ ok: true, ...(await handler(payload)) });
    } catch (err) {
        if (!err.status) console.error(err);
        respond({ ok: false, message: err.status ? err.message : 'Something went wrong on our side' });
    }
};

const requireId = (id) => {
    if (typeof id !== 'string' || !mongoose.isValidObjectId(id)) {
        throw Object.assign(new Error('Invalid conversation id'), { status: 400 });
    }
    return id;
};

const createSockets = (httpServer) => {
    const io = new Server(httpServer, {
        cors: { origin: env.clientUrls, methods: ['GET', 'POST'] },
        maxHttpBufferSize: 1e5
    });

    // No one gets a connection without a valid login token.
    io.use(async (socket, next) => {
        try {
            socket.data.user = await userFromToken(socket.handshake.auth?.token);
            next();
        } catch (err) {
            next(new Error(err.status ? err.message : 'Could not connect'));
        }
    });

    io.on('connection', (socket) => {
        const { user } = socket.data;
        socketsOpen.inc();
        socket.on('disconnect', () => socketsOpen.dec());
        // Every device of this person gets their notifications.
        socket.join(userRoom(user._id));

        socket.on('joinChat', reply(async (conversationId) => {
            const chat = await chatFor(user, requireId(conversationId), 'participants');
            await socket.join(String(chat._id));
        }));

        socket.on('leaveChat', reply(async (conversationId) => {
            await socket.leave(requireId(conversationId));
        }));

        // The sender always comes from the token, never from the payload.
        socket.on('sendMessage', reply(async (data) => ({
            message: await sendMessage(io, user, requireId(data?.conversationId), data?.text)
        })));
    });

    return io;
};

module.exports = createSockets;
