const Chat = require('../models/Chat');
const Message = require('../models/Message');
const User = require('../models/User');
const Advertisement = require('../models/Advertisement');
const { ApiError } = require('../utils/http');
const { notifyMessage, userRoom } = require('./notificationService');
const { messagesSent, messageDuration } = require('../utils/metrics');

/** True when this person has the chat open somewhere, so a notification would only be noise. */
const isReading = (io, userId, chatId) => {
    const rooms = io?.sockets.adapter.rooms;
    const reading = rooms?.get(String(chatId));
    return Boolean(reading) && [...(rooms.get(userRoom(userId)) || [])].some((socketId) => reading.has(socketId));
};

const MAX_MESSAGE_LENGTH = 2000;

const chatKey = (a, b, adId) => `${[String(a), String(b)].sort().join(':')}:${adId || 'none'}`;

const openChat = async (user, otherUserId, adId) => {
    if (String(user._id) === String(otherUserId)) throw new ApiError(400, 'You cannot start a chat with yourself');
    const other = await User.findById(otherUserId).select('role');
    if (!other) throw new ApiError(404, 'That person was not found');
    if (adId && !(await Advertisement.exists({ _id: adId }))) throw new ApiError(404, 'Listing not found');

    // Chats made before `key` existed are found by their participants.
    const legacy = await Chat.findOne({
        participants: { $all: [user._id, other._id], $size: 2 },
        adId: adId || null
    });
    if (legacy) return legacy;

    const people = [user, other];
    const idOf = (role) => people.find((p) => p.role === role)?._id || null;
    const key = chatKey(user._id, other._id, adId);
    const create = () => Chat.findOneAndUpdate(
        { key },
        {
            $setOnInsert: {
                key,
                participants: [user._id, other._id],
                buyerId: idOf('buyer'),
                representativeId: idOf('representative'),
                adId: adId || null,
                messagesMoved: true,
                lastMessage: null,
                updatedAt: new Date()
            }
        },
        { upsert: true, returnDocument: 'after' }
    );
    // Two upserts can race; the loser hits the unique index and then finds the winner's chat.
    return create().catch((err) => (err.code === 11000 ? create() : Promise.reject(err)));
};

/** Returns the chat, or fails if this person is not in it. */
const chatFor = async (user, chatId, select) => {
    const chat = await Chat.findById(chatId).select(select || '');
    if (!chat) throw new ApiError(404, 'Chat not found');
    if (!chat.participants.some((id) => id.equals(user._id))) throw new ApiError(403, 'You are not part of this chat');
    return chat;
};

/** Saves a message and delivers it to everyone in the chat. Used by both the REST route and the socket. */
const sendMessage = async (io, user, chatId, rawText) => {
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (!text) throw new ApiError(400, 'Write a message first');
    if (text.length > MAX_MESSAGE_LENGTH) throw new ApiError(400, `Messages can be up to ${MAX_MESSAGE_LENGTH} characters`);

    const done = messageDuration.startTimer();
    const chat = await chatFor(user, chatId, 'participants');
    const saved = await Message.create({ chatId: chat._id, senderId: user._id, text });
    const { _id, timestamp } = saved;
    // Two messages can finish out of order. The filter keeps the newer one as the last.
    await Chat.updateOne(
        { _id: chat._id, $or: [{ lastMessage: null }, { 'lastMessage.timestamp': { $lte: timestamp } }] },
        { lastMessage: { _id, senderId: user._id, text, timestamp }, updatedAt: timestamp }
    );

    const message = {
        _id: String(_id),
        conversationId: String(chat._id),
        senderId: { _id: String(user._id), name: user.name, role: user.role },
        text,
        timestamp
    };
    io?.to(String(chat._id)).emit('receiveMessage', message);
    messagesSent.inc();
    done();
    const away = chat.participants.filter((id) => !id.equals(user._id) && !isReading(io, id, chat._id));
    await Promise.all(away.map((id) => notifyMessage(io, id, chat._id, user.name)));
    return message;
};

const PAGE = 50;

/** One page of a chat, oldest first. `before` is the id of the oldest message the reader already has. */
const messagesOf = async (chatId, before) => {
    const found = await Message.find({ chatId, ...(before && { _id: { $lt: before } }) })
        .sort({ _id: -1 })
        .limit(PAGE + 1)
        .populate('senderId', 'name role')
        .lean();
    return { messages: found.slice(0, PAGE).reverse(), hasMore: found.length > PAGE };
};

module.exports = { openChat, chatFor, messagesOf, sendMessage, chatKey, MAX_MESSAGE_LENGTH };
