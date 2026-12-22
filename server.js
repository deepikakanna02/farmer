require('dotenv').config();
const http = require('http');
const mongoose = require('mongoose');
const app = require('./app');
const connectDB = require('./config/db');
const { assertEnv } = require('./config/env');
const createSockets = require('./sockets');
const { demoEnabled, resetDemo } = require('./services/demoService');
const { upgradeOldDocuments } = require('./services/upgradeService');

const start = async () => {
    assertEnv();
    await connectDB();
    const upgraded = await upgradeOldDocuments();
    if (upgraded) console.log(`Upgraded ${upgraded} older documents`);

    if (demoEnabled()) await resetDemo();

    const server = http.createServer(app);
    const io = createSockets(server);
    app.set('socketio', io);

    const port = process.env.PORT || 5000;
    server.listen(port, () => console.log(`Farm Trade API listening on port ${port}`));

    let stopping = false;
    const shutdown = async (signal) => {
        if (stopping) return;
        stopping = true;
        console.log(`${signal} received, shutting down`);
        // Do not wait forever on a stuck connection.
        setTimeout(() => process.exit(1), 10000).unref();
        // Stop taking requests first, then close the database they were using.
        await io.close();
        await mongoose.connection.close();
        process.exit(0);
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
};

start().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
