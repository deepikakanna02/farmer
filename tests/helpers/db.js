const os = require('os');
const mongoose = require('mongoose');

beforeAll(async () => {
    await mongoose.connect(process.env.MONGO_URI, {
        serverSelectionTimeoutMS: 5000,
        // The driver loads "os" with import(), which Jest's sandbox does not support, so hand it over.
        runtimeAdapters: { os }
    });
    // Start clean: indexes from an earlier version of the code would otherwise stay.
    await mongoose.connection.dropDatabase();
    // Build unique indexes before any test relies on them.
    await Promise.all(Object.values(mongoose.models).map((model) => model.createIndexes()));
});

afterEach(async () => {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
    await mongoose.disconnect();
});
