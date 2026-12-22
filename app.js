const path = require('path');
const express = require('express');
const cors = require('cors');
const { default: helmet } = require('helmet');
const mongoose = require('mongoose');
const { rateLimit } = require('express-rate-limit');
const { env } = require('./config/env');
const requestLog = require('./middleware/requestLog');
const { notFound, errorHandler } = require('./middleware/errors');

const app = express();

// Hosts such as Render put one proxy in front; without this every visitor shares one rate limit.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(requestLog);
app.use(helmet());
app.use(cors({ origin: env.clientUrls }));
app.use(express.json({ limit: '100kb' }));

// Photos uploaded before they moved to the database. "sandbox" stops an old HTML upload from running scripts.
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
    setHeaders: (res) => res.set({
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cross-Origin-Resource-Policy': 'cross-origin'
    })
}));

const limiter = (limit, message) => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.isTest && process.env.TEST_RATE_LIMIT !== 'on',
    message: { success: false, message, data: null }
});

app.get('/api/health', (req, res) => {
    const db = mongoose.connection.readyState === 1;
    res.status(db ? 200 : 503).json({ status: db ? 'healthy' : 'unhealthy', db, uptime: Math.round(process.uptime()) });
});
app.use('/metrics', require('./routes/metricsRoutes'));
app.use('/api/images', require('./routes/imageRoutes'));

app.use('/api', limiter(1000, 'Too many requests. Please wait a few minutes.'));
app.use('/api/auth', limiter(30, 'Too many attempts. Please wait a few minutes.'), require('./routes/authRoutes'));
app.use('/api/ads', require('./routes/adRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/offers', require('./routes/offerRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/stats', require('./routes/statsRoutes'));
app.use('/api/jobs', require('./routes/jobRoutes'));
app.use('/api/chat', require('./routes/chatRoutes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
