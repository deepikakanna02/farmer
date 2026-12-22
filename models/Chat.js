const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true },
    timestamp: { type: Date, default: Date.now }
});

const chatSchema = new mongoose.Schema({
    // "<lower user id>:<higher user id>:<listing id or none>". Makes opening the same chat twice return one chat.
    key: { type: String },
    participants: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
    buyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    representativeId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // optional
    adId: { type: mongoose.Schema.Types.ObjectId, ref: 'Advertisement' },
    // For the chat list, so it does not have to read any messages.
    lastMessage: { type: messageSchema, default: null },
    // Messages now have their own collection. Chats from before that keep their copy here, and it is never loaded.
    messages: { type: [messageSchema], select: false, default: undefined },
    messagesMoved: { type: Boolean, default: true, select: false },
    updatedAt: { type: Date, default: Date.now }
});

chatSchema.index({ key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });
chatSchema.index({ participants: 1, updatedAt: -1 });

module.exports = mongoose.model('Chat', chatSchema);
