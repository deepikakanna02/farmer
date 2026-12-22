// Rebuilds the sample accounts and their data: npm run demo:reset
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { resetDemo } = require('../services/demoService');

connectDB()
    .then(() => resetDemo())
    .then(() => console.log('Sample data is ready'))
    .catch((err) => { console.error(err.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
