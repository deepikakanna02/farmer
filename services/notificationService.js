const Notification = require('../models/Notification');

const userRoom = (userId) => `user:${userId}`;

const deliver = (io, notification) => {
    const { _id, type, text, link, read, createdAt, userId } = notification;
    io?.to(userRoom(userId)).emit('notification', { _id: String(_id), type, text, link, read, createdAt });
};

/** Saves a notification and shows it live. A failure here must never undo the action that caused it. */
const notify = async (io, userId, { type, text, link }) => {
    try {
        deliver(io, await Notification.create({ userId, type, text, link }));
    } catch (err) {
        console.error('Could not notify:', err.message);
    }
};

/** Ten unread messages in one chat are one notification, not ten. */
const notifyMessage = async (io, userId, chatId, senderName) => {
    try {
        const link = `/chat/${chatId}`;
        const notification = await Notification.findOneAndUpdate(
            { userId, type: 'message', link, read: false },
            { $set: { text: `New message from ${senderName}`, createdAt: new Date() } },
            { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
        );
        deliver(io, notification);
    } catch (err) {
        console.error('Could not notify:', err.message);
    }
};

module.exports = { notify, notifyMessage, userRoom };
