const crypto = require('crypto');
const { httpDuration } = require('../utils/metrics');
const { env } = require('../config/env');

/**
 * The route pattern, such as /api/ads/:id, so that every listing does not become its own metric.
 * Express clears baseUrl when a request ends in an error, so the prefix comes from the address then.
 */
const routeOf = (req) => {
    if (!req.route) return 'unmatched';
    const pattern = String(req.route.path);
    if (req.baseUrl || pattern.startsWith('/api')) return req.baseUrl + pattern;
    const segments = req.originalUrl.split('?')[0].toLowerCase().split('/').slice(1);
    return `/${segments.slice(0, segments[0] === 'api' ? 2 : 1).join('/')}${pattern}`;
};

/**
 * Gives every request an id, measures it, and writes one JSON line when it ends. The id is also in
 * the X-Request-Id header, so a problem someone reports can be found in the log.
 * The query string is left out because it can hold what a person searched for.
 */
const requestLog = (req, res, next) => {
    req.id = crypto.randomUUID();
    res.set('X-Request-Id', req.id);
    const started = process.hrtime.bigint();
    res.on('finish', () => {
        const seconds = Number(process.hrtime.bigint() - started) / 1e9;
        const route = routeOf(req);
        httpDuration.observe({ method: req.method, route, status: res.statusCode }, seconds);
        if (env.isTest || route === '/api/health') return;
        console.log(JSON.stringify({
            time: new Date().toISOString(), id: req.id, method: req.method, route, status: res.statusCode,
            ms: Math.round(seconds * 1000), user: req.user?._id
        }));
    });
    next();
};

module.exports = requestLog;
