const Chat = require('../models/Chat');
const { openChat, chatFor, sendMessage } = require('../services/chatService');
const { asyncHandler, ok } = require('../utils/http');

exports.createOrGetChat = asyncHandler(async (req, res) => {
    ok(res, await openChat(req.user, req.body.otherUserId, req.body.adId));
});

exports.getChat = asyncHandler(async (req, res) => {
    const chat = await chatFor(req.user, req.params.conversationId);
    await chat.populate([
        { path: 'participants', select: 'name role' },
        { path: 'adId', select: 'cropName' },
        { path: 'messages.senderId', select: 'name role' }
    ]);
    ok(res, chat);
});

exports.addMessage = asyncHandler(async (req, res) => {
    const message = await sendMessage(req.app.get('socketio'), req.user, req.body.conversationId, req.body.text);
    ok(res, message, 'Message sent', 201);
});

exports.getUserChats = asyncHandler(async (req, res) => {
    // Only the last message is needed for the list, not whole histories.
    const chats = await Chat.find({ participants: req.user._id }, { messages: { $slice: -1 } })
        .populate('participants', 'name role')
        .populate('adId', 'cropName')
        .sort({ updatedAt: -1 });
    ok(res, chats);
});
