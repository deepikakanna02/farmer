/**
 * Chat load test: many logged-in sockets, two people per chat, messages sent at a fixed rate.
 * Latency is measured from "sendMessage" on one socket to "receiveMessage" on the other person's.
 *
 *   npm run loadtest -- --clients 1000 --rate 200 --seconds 15 --history 0
 *
 * It starts its own server on port 5055 with its own database (farmtrade_load), which is dropped before and after.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { io } = require('socket.io-client');
const User = require('../models/User');
const Chat = require('../models/Chat');
const { chatKey } = require('../services/chatService');

const options = { clients: 1000, rate: 200, seconds: 15, history: 0 };
process.argv.slice(2).forEach((arg, i, all) => {
    const name = arg.replace('--', '');
    if (name in options) options[name] = Number(all[i + 1]);
});
const { clients, rate, seconds, history } = options;

const PORT = 5055;
const DB = 'mongodb://localhost:27017/farmtrade_load';
const SECRET = 'load-test-secret-load-test-secret-load';
const root = path.join(__dirname, '..');
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? NaN;
const summary = (values) => {
    const sorted = [...values].sort((a, b) => a - b);
    const ms = (p) => Number(percentile(sorted, p).toFixed(1));
    return { p50: ms(0.5), p95: ms(0.95), p99: ms(0.99), max: ms(1) };
};

/** Memory and CPU time of the server process, read from Linux. Empty elsewhere. */
const usage = (pid) => {
    try {
        const rss = Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'))[1]) / 1024;
        const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ');
        return { rss, cpu: (Number(stat[11]) + Number(stat[12])) / 100 };
    } catch {
        return { rss: NaN, cpu: NaN };
    }
};

const seed = async () => {
    await mongoose.connection.dropDatabase();
    const users = Array.from({ length: clients }, (_, i) => ({
        _id: new mongoose.Types.ObjectId(), name: `Load ${i}`, email: `load${i}@example.com`, password: 'not-a-login', role: i % 2 ? 'farmer' : 'buyer'
    }));
    await User.insertMany(users);
    const messageOf = (a, b, i) => ({ senderId: i % 2 ? a._id : b._id, text: `Earlier message ${i}, about quantity and loading time`, timestamp: new Date(Date.now() - (history - i) * 1000) });
    const chats = [];
    for (let i = 0; i + 1 < clients; i += 2) {
        const [a, b] = [users[i], users[i + 1]];
        chats.push({ _id: new mongoose.Types.ObjectId(), key: chatKey(a._id, b._id), participants: [a._id, b._id], adId: null });
    }
    const past = (i) => Array.from({ length: history }, (_, m) => messageOf(users[i * 2], users[i * 2 + 1], m));
    const hasOwnCollection = fs.existsSync(path.join(root, 'models/Message.js'));
    for (let i = 0; i < chats.length; i += 100) {
        const part = chats.slice(i, i + 100);
        await Chat.insertMany(part.map((c, n) => (hasOwnCollection ? c : { ...c, messages: past(i + n) })));
        if (hasOwnCollection && history) {
            await require('../models/Message').insertMany(part.flatMap((c, n) => past(i + n).map((m) => ({ ...m, chatId: c._id }))));
        }
    }
    return { users, chats };
};

const run = async () => {
    await mongoose.connect(DB);
    const { users, chats } = await seed();
    const server = spawn(process.execPath, ['server.js'], {
        cwd: root, stdio: ['ignore', 'ignore', 'inherit'],
        env: { ...process.env, PORT: String(PORT), MONGO_URI: DB, JWT_SECRET: SECRET, DEMO_MODE: 'off' }
    });
    for (let i = 0; i < 100; i += 1) {
        if (await fetch(`http://localhost:${PORT}/api/health`).then((r) => r.ok, () => false)) break;
        await sleep(100);
    }

    const sockets = [];
    const connectTimes = [];
    let failed = 0;
    const connect = (user, i) => new Promise((resolve) => {
        const started = performance.now();
        const token = jwt.sign({ id: user._id, role: user.role }, SECRET);
        const socket = io(`http://localhost:${PORT}`, { transports: ['websocket'], auth: { token }, reconnection: false, forceNew: true });
        socket.on('connect_error', () => { failed += 1; resolve(); });
        socket.on('connect', async () => {
            const { ok } = await socket.timeout(20000).emitWithAck('joinChat', String(chats[Math.floor(i / 2)]._id)).catch(() => ({ ok: false }));
            if (!ok) failed += 1;
            connectTimes.push(performance.now() - started);
            sockets[i] = socket;
            resolve();
        });
    });
    const connectStart = performance.now();
    for (let i = 0; i < clients; i += 100) await Promise.all(users.slice(i, i + 100).map((u, n) => connect(u, i + n)));
    const connectSeconds = (performance.now() - connectStart) / 1000;

    const sentAt = new Map();
    const latencies = [];
    const acks = [];
    let sent = 0;
    let rejected = 0;
    sockets.forEach((socket, i) => socket?.on('receiveMessage', (m) => {
        const [sender, id] = m.text.split(' ');
        // Both people get the message. Only the other person's copy counts.
        if (Number(sender) !== i && sentAt.has(id)) latencies.push(performance.now() - sentAt.get(id));
    }));

    const before = usage(server.pid);
    const start = performance.now();
    while (performance.now() - start < seconds * 1000) {
        const due = Math.floor(((performance.now() - start) / 1000) * rate);
        while (sent < due) {
            const i = Math.floor(Math.random() * clients);
            const id = String(sent);
            sent += 1;
            const now = performance.now();
            sentAt.set(id, now);
            sockets[i]?.timeout(20000).emitWithAck('sendMessage', { conversationId: String(chats[Math.floor(i / 2)]._id), text: `${i} ${id} hello from the load test` })
                .then((ack) => { if (ack.ok) acks.push(performance.now() - now); else rejected += 1; }, () => { rejected += 1; });
        }
        await sleep(5);
    }
    const sendSeconds = (performance.now() - start) / 1000;
    for (let i = 0; i < 100 && latencies.length < sent - rejected; i += 1) await sleep(100);
    const after = usage(server.pid);

    console.log(JSON.stringify({
        clients, history, connected: sockets.filter((s) => s?.connected).length, failed, connectSeconds: Number(connectSeconds.toFixed(1)), connectMs: summary(connectTimes),
        sent, delivered: latencies.length, rejected, messagesPerSecond: Math.round(sent / sendSeconds),
        latencyMs: summary(latencies), ackMs: summary(acks),
        serverMemoryMB: Math.round(after.rss), serverCpuPercent: Math.round(((after.cpu - before.cpu) / sendSeconds) * 100)
    }));

    sockets.forEach((s) => s?.close());
    server.kill('SIGTERM');
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    process.exit(failed || rejected || latencies.length < sent ? 1 : 0);
};

run().catch((err) => { console.error(err); process.exit(1); });
