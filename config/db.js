const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
        console.log('Connected to MongoDB');
    } catch (error) {
        // Never print the URI: it contains the database password.
        console.error('MongoDB connection error:', error.message);
        console.error('Check MONGO_URI, network access and the Atlas IP access list.');
        throw error;
    }
};

module.exports = connectDB;
