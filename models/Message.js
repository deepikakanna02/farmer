const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

/** One document per message. Sending costs the same whether a chat has ten messages or ten thousand. */
const messageSchema = new mongoose.Schema({
    chatId: { type: ObjectId, ref: 'Chat', required: true },
    senderId: { type: ObjectId, ref: 'User', required: true },
    text: { type: String, required: true },
    timestamp: { type: Date, default: Date.now }
});

// Ids grow over time, so this index gives the newest page of a chat without sorting.
messageSchema.index({ chatId: 1, _id: -1 });

module.exports = mongoose.model('Message', messageSchema);
