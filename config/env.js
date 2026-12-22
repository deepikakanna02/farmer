const list = (value) => (value || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);

/** Settings are read when used, so tests can change them. */
const env = {
    get isProduction() { return process.env.NODE_ENV === 'production'; },
    get isTest() { return process.env.NODE_ENV === 'test'; },
    get jwtSecret() {
        const secret = process.env.JWT_SECRET;
        // There is deliberately no fallback: a known default would let anyone forge a login.
        if (!secret) throw new Error('JWT_SECRET is not set');
        return secret;
    },
    get clientUrls() {
        const urls = list(process.env.CLIENT_URL);
        return urls.length ? urls : ['http://localhost:5173'];
    },
    get repInviteCode() { return process.env.REP_INVITE_CODE || ''; }
};

/** Stops the server at start-up, with one clear message, when a required setting is missing. */
const assertEnv = () => {
    const missing = ['MONGO_URI', 'JWT_SECRET'].filter((name) => !process.env[name]);
    if (missing.length) {
        throw new Error(`Missing environment variables: ${missing.join(', ')}. See .env.example.`);
    }
    if (env.isProduction && process.env.JWT_SECRET.length < 32) {
        throw new Error('JWT_SECRET must be at least 32 characters in production.');
    }
};

module.exports = { env, assertEnv };
