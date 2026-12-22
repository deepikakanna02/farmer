const Chat = require('../models/Chat');
const { openChat, chatFor, messagesOf, sendMessage } = require('../services/chatService');
const { asyncHandler, ok } = require('../utils/http');

exports.createOrGetChat = asyncHandler(async (req, res) => {
    ok(res, await openChat(req.user, req.body.otherUserId, req.body.adId));
});

exports.getChat = asyncHandler(async (req, res) => {
    const chat = await chatFor(req.user, req.params.conversationId);
    await chat.populate([
        { path: 'participants', select: 'name role' },
        { path: 'adId', select: 'cropName' }
    ]);
    ok(res, { ...chat.toObject(), ...await messagesOf(chat._id) });
});

/** Older messages, for scrolling back. */
exports.getMessages = asyncHandler(async (req, res) => {
    const chat = await chatFor(req.user, req.params.conversationId, 'participants');
    ok(res, await messagesOf(chat._id, req.query.before));
});

exports.addMessage = asyncHandler(async (req, res) => {
    const message = await sendMessage(req.app.get('socketio'), req.user, req.body.conversationId, req.body.text);
    ok(res, message, 'Message sent', 201);
});

exports.getUserChats = asyncHandler(async (req, res) => {
    const chats = await Chat.find({ participants: req.user._id })
        .populate('participants', 'name role')
        .populate('adId', 'cropName')
        .sort({ updatedAt: -1 });
    ok(res, chats);
});
