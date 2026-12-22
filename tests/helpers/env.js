process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-only-used-by-the-test-suite';
process.env.CLIENT_URL = 'http://localhost:5173';
// Each Jest worker gets its own database, so test files can run at the same time.
const base = process.env.MONGO_URI_TEST || 'mongodb://localhost:27017';
process.env.MONGO_URI = `${base.replace(/\/$/, '')}/farmtrade_test_${process.env.JEST_WORKER_ID}`;
