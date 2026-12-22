const client = require('prom-client');

const registry = new client.Registry();
client.collectDefaultMetrics({ register: registry });

const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Time to answer HTTP requests',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry]
});
const socketsOpen = new client.Gauge({ name: 'chat_connections', help: 'Open socket connections', registers: [registry] });
const messagesSent = new client.Counter({ name: 'chat_messages_total', help: 'Chat messages saved and delivered', registers: [registry] });
const messageDuration = new client.Histogram({
    name: 'chat_message_duration_seconds',
    help: 'Time to save and deliver one chat message',
    buckets: [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.5, 1],
    registers: [registry]
});

module.exports = { registry, httpDuration, socketsOpen, messagesSent, messageDuration };
