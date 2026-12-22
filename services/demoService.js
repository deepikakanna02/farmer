const mongoose = require('mongoose');
const User = require('../models/User');
const Advertisement = require('../models/Advertisement');
const Offer = require('../models/Offer');
const Order = require('../models/Order');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const Job = require('../models/Job');
const JobApplication = require('../models/JobApplication');
const Notification = require('../models/Notification');
const { chatKey } = require('./chatService');
const { round2 } = require('./dealService');

// Public on purpose: these accounts exist so anyone can try the app.
const DEMO_PASSWORD = 'demo-farm-2026';
const DAY = 24 * 60 * 60 * 1000;

// Fixed ids, so a visitor stays logged in when the sample data is rebuilt.
const id = (n) => new mongoose.Types.ObjectId(`de30000000000000000000${String(n).padStart(2, '0')}`);
/** @type {Record<string, any>} */
const PEOPLE = {
    farmer: { _id: id(1), name: 'Asha Patil', email: 'demo.farmer@example.com', role: 'farmer', contactNumber: '+91 90000 00001' },
    buyer: { _id: id(2), name: 'Ravi Traders', email: 'demo.buyer@example.com', role: 'buyer', contactNumber: '+91 90000 00002' },
    representative: { _id: id(3), name: 'Meera Nair', email: 'demo.rep@example.com', role: 'representative', contactNumber: '+91 90000 00003' },
    farmer2: { _id: id(4), name: 'Gurpreet Singh', email: 'sample.farmer2@example.com', role: 'farmer' },
    farmer3: { _id: id(5), name: 'Lakshmi Reddy', email: 'sample.farmer3@example.com', role: 'farmer' },
    buyer2: { _id: id(6), name: 'Green Basket', email: 'sample.buyer2@example.com', role: 'buyer' }
};

// seller, crop, kg, price, village, district, state, state of the listing, description
/** @type {any[][]} */
const LISTINGS = [
    ['farmer', 'Tomato', 1200, 24, 'Narayangaon', 'Pune', 'Maharashtra', 'verified', 'Firm, medium-size tomatoes, picked at the breaker stage so they travel well. Packed in 20 kg crates.'],
    ['farmer', 'Red onion', 3000, 21, 'Lasalgaon', 'Nashik', 'Maharashtra', 'verified', 'Cured for 12 days after harvest. 50 to 60 mm bulbs with dry outer skin.'],
    ['farmer', 'Alphonso mango', 800, 180, 'Devgad', 'Sindhudurg', 'Maharashtra', 'verified', 'Hand-picked with stems on, ripened in hay. No carbide. Around 250 g each.'],
    ['farmer', 'Green chilli', 450, 42, 'Junnar', 'Pune', 'Maharashtra', 'waiting', 'G4 variety, bright green, harvested every four days.'],
    ['farmer', 'Pomegranate', 600, 95, 'Baramati', 'Pune', 'Maharashtra', 'rejected', 'Bhagwa variety, deep red arils.'],
    ['farmer2', 'Basmati rice', 5000, 92, 'Taraori', 'Karnal', 'Haryana', 'verified', 'Pusa 1121, aged 11 months. Moisture under 13 percent.'],
    ['farmer2', 'Wheat', 12000, 27, 'Khanna', 'Ludhiana', 'Punjab', 'verified', 'Sharbati wheat, cleaned and graded, in 50 kg bags.'],
    ['farmer2', 'Potato', 4000, 16, 'Shahabad', 'Kurukshetra', 'Haryana', 'verified', 'Kufri Pukhraj, washed and sorted, 45 to 70 mm.'],
    ['farmer2', 'Mustard seed', 1500, 61, 'Hansi', 'Hisar', 'Haryana', 'waiting', 'About 41 percent oil content, sun-dried.'],
    ['farmer3', 'Tomato', 900, 28, 'Madanapalle', 'Annamayya', 'Andhra Pradesh', 'verified', 'Hybrid tomatoes, deep red, sorted by size.'],
    ['farmer3', 'Turmeric', 700, 118, 'Armoor', 'Nizamabad', 'Telangana', 'verified', 'Double-polished fingers, curcumin around 3.5 percent.'],
    ['farmer3', 'Banana', 2200, 19, 'Tadipatri', 'Anantapur', 'Andhra Pradesh', 'verified', 'Grand Naine, cut at 75 percent maturity for transport.'],
    ['farmer3', 'Groundnut', 1300, 66, 'Dharmavaram', 'Sri Sathya Sai', 'Andhra Pradesh', 'verified', 'Bold kernels, hand-sorted, sun-dried to 8 percent moisture.'],
    ['farmer3', 'Red onion', 2500, 23, 'Kurnool', 'Kurnool', 'Andhra Pradesh', 'verified', 'Kharif onion, 45 to 55 mm, in 50 kg mesh bags.'],
    ['farmer', 'Brinjal', 700, 32, 'Jamner', 'Jalgaon', 'Maharashtra', 'verified', 'Bharta type, 250 to 350 g each, cut with the cap on. Packed in 15 kg crates.'],
    ['farmer2', 'Carrot', 1800, 29, 'Rai', 'Sonipat', 'Haryana', 'verified', 'Washed and graded, tops trimmed, in 25 kg bags.'],
    ['farmer3', 'Capsicum', 500, 48, 'Kuppam', 'Chittoor', 'Andhra Pradesh', 'verified', 'Green, four-lobed, thick walls. Packed in 10 kg boxes.']
];

// listing, buyer, kg, price, days ago, status
/** @type {any[][]} */
const PAST_ORDERS = [
    [0, 'buyer', 400, 22, 158, 'delivered'], [1, 'buyer', 900, 19, 131, 'delivered'], [2, 'buyer2', 120, 175, 118, 'delivered'],
    [0, 'buyer2', 350, 25, 96, 'delivered'], [1, 'buyer', 1100, 20, 74, 'delivered'], [2, 'buyer', 90, 178, 61, 'delivered'],
    [0, 'buyer', 500, 23, 40, 'delivered'], [1, 'buyer2', 800, 21, 24, 'delivered'], [2, 'buyer', 150, 172, 12, 'dispatched'],
    [0, 'buyer', 300, 24, 3, 'confirmed'], [5, 'buyer', 600, 90, 88, 'delivered'], [10, 'buyer', 150, 115, 45, 'delivered'],
    [6, 'buyer', 2000, 26, 19, 'delivered']
];

const demoEnabled = () => process.env.DEMO_MODE === 'on';

const removeSampleData = async () => {
    /** @type {any[]} */
    const people = await User.distinct('_id', { isDemo: true });
    /** @type {any[]} */
    const ads = await Advertisement.distinct('_id', { farmerId: { $in: people } });
    /** @type {any[]} */
    const jobs = await Job.distinct('_id', { createdBy: { $in: people } });
    /** @type {any[]} */
    const chats = await Chat.distinct('_id', { participants: { $in: people } });
    await Promise.all([
        Message.deleteMany({ chatId: { $in: chats } }),
        Offer.deleteMany({ $or: [{ buyerId: { $in: people } }, { adId: { $in: ads } }] }),
        Order.deleteMany({ $or: [{ buyerId: { $in: people } }, { farmerId: { $in: people } }] }),
        Chat.deleteMany({ _id: { $in: chats } }),
        JobApplication.deleteMany({ $or: [{ applicantId: { $in: people } }, { jobId: { $in: jobs } }] }),
        Notification.deleteMany({ userId: { $in: people } })
    ]);
    await Promise.all([
        Advertisement.deleteMany({ _id: { $in: ads } }), Job.deleteMany({ _id: { $in: jobs } }), User.deleteMany({ isDemo: true })
    ]);
};

/** Rebuilds the sample data. Only touches documents that belong to accounts marked isDemo. */
const resetDemo = async (now = Date.now()) => {
    await removeSampleData();
    const ago = (days) => new Date(now - days * DAY);

    await Promise.all(Object.values(PEOPLE).map((p) => User.create({ ...p, password: DEMO_PASSWORD, isDemo: true })));

    const ads = await Promise.all(LISTINGS.map(([seller, cropName, quantity, pricePerKg, village, district, state, status, description], i) =>
        Advertisement.create({
            cropName, pricePerKg, description,
            // What is left plus what the past orders below already sold.
            quantity: quantity + PAST_ORDERS.reduce((kg, order) => kg + (order[0] === i ? order[2] : 0), 0),
            availableQuantity: quantity,
            farmLocation: { village, district, state },
            harvestTime: new Date(now + (3 + i * 2) * DAY),
            farmerId: PEOPLE[seller]._id,
            isVerified: status === 'verified',
            verifiedBy: status === 'verified' ? PEOPLE.representative._id : null,
            rejectionReason: status === 'rejected' ? 'Please add the harvest grade and how the fruit is packed' : null,
            createdAt: ago(status === 'waiting' ? i / 10 : 10 + i * 11)
        })));

    const offer = (adIndex, buyer, price, quantity, status, days, counter) => {
        const history = [{ by: 'buyer', price, quantity, at: ago(days) }];
        if (counter) history.push({ by: 'farmer', price: counter, quantity, at: ago(days / 2) });
        return {
            adId: ads[adIndex]._id, buyerId: PEOPLE[buyer]._id, offerPrice: counter || price, quantity, status, history,
            open: ['pending', 'countered'].includes(status), createdAt: ago(days)
        };
    };

    const accepted = await Offer.insertMany(PAST_ORDERS.map(([ad, buyer, kg, price, days]) => offer(ad, buyer, price, kg, 'accepted', days + 1)));
    await Order.insertMany(PAST_ORDERS.map(([ad, buyer, quantity, pricePerKg, days, status], i) => ({
        offerId: accepted[i]._id, adId: ads[ad]._id, buyerId: PEOPLE[buyer]._id, farmerId: ads[ad].farmerId,
        cropName: ads[ad].cropName, quantity, pricePerKg, total: round2(quantity * pricePerKg), status, paymentStatus: status === 'delivered' ? 'paid' : 'unpaid', createdAt: ago(days)
    })));
    await Offer.insertMany([
        offer(0, 'buyer', 21, 300, 'pending', 0.3),
        offer(1, 'buyer2', 18, 1000, 'pending', 0.8),
        offer(2, 'buyer', 160, 100, 'countered', 1.5, 172),
        offer(5, 'buyer', 86, 800, 'countered', 2, 90),
        offer(1, 'buyer', 15, 500, 'rejected', 28),
        offer(7, 'buyer', 12, 900, 'rejected', 33)
    ]);

    const message = (who, text, hours) => ({ senderId: PEOPLE[who]._id, text, timestamp: new Date(now - hours * 3600e3) });
    const chat = async (ad, a, b, messages) => {
        const made = await Chat.create({
            key: chatKey(PEOPLE[a]._id, PEOPLE[b]._id, ads[ad]._id), participants: [PEOPLE[a]._id, PEOPLE[b]._id],
            buyerId: PEOPLE[a]._id, adId: ads[ad]._id, lastMessage: messages.at(-1), updatedAt: messages.at(-1).timestamp
        });
        await Message.insertMany(messages.map((m) => ({ ...m, chatId: made._id })));
        return made;
    };
    const [tomatoChat] = await Promise.all([
        chat(0, 'buyer', 'farmer', [
            message('buyer', 'Hello, are these tomatoes from this week\'s picking?', 7.5),
            message('farmer', 'Yes, picked on Tuesday. The next picking is on Saturday.', 7.2),
            message('buyer', 'Good. Can you load 300 kg from Narayangaon on Sunday morning?', 6.9),
            message('farmer', 'Sunday 7 am works. I will keep 15 crates ready.', 6.6)
        ]),
        chat(5, 'buyer', 'farmer2', [
            message('buyer', 'Do you have a moisture report for the basmati?', 30),
            message('farmer2', 'Yes, 12.4 percent. I can share the lab slip at loading.', 28)
        ])
    ]);

    const jobs = await Job.create([
        { title: 'Field verification officer', companyName: 'Farm Trade', salary: '₹28,000 a month', description: 'Visit farms around Pune and Nashik, check crops against their listings and take photos. Two-wheeler needed.', createdBy: PEOPLE.representative._id, createdAt: ago(4) },
        { title: 'Cold storage supervisor', companyName: 'Sahyadri Cold Chain', salary: '₹32,000 a month', description: 'Run the night shift at a 500-tonne store in Nashik. Experience with temperature logs is useful.', createdBy: PEOPLE.representative._id, createdAt: ago(9) },
        { title: 'Harvest crew lead', companyName: 'Devgad Growers', salary: '₹900 a day', description: 'Lead a crew of twelve through the mango harvest, April to June. Food and stay included.', createdBy: PEOPLE.representative._id, createdAt: ago(15) }
    ]);
    await JobApplication.create({ jobId: jobs[0]._id, applicantId: PEOPLE.farmer._id, createdAt: ago(2) });
    await JobApplication.create({ jobId: jobs[0]._id, applicantId: PEOPLE.buyer2._id, status: 'reviewed', createdAt: ago(3) });

    const note = (who, type, text, link, hours, read = false) => ({ userId: PEOPLE[who]._id, type, text, link, read, createdAt: new Date(now - hours * 3600e3) });
    await Notification.insertMany([
        note('farmer', 'offer', 'Ravi Traders offered 300 kg at ₹21/kg for Tomato', '/my-offers', 7),
        note('farmer', 'offer', 'Green Basket offered 1000 kg at ₹18/kg for Red onion', '/my-offers', 19),
        note('farmer', 'listing', 'Your Pomegranate listing needs a change: Please add the harvest grade and how the fruit is packed', `/ads/${ads[4]._id}`, 50, true),
        note('buyer', 'offer', 'Asha Patil suggested 100 kg at ₹172/kg for Alphonso mango', '/my-offers', 18),
        note('buyer', 'message', 'New message from Asha Patil', `/chat/${tomatoChat._id}`, 6.6),
        note('buyer', 'order', 'Asha Patil marked the Alphonso mango order as dispatched', '/orders', 40, true),
        note('representative', 'job', 'Asha Patil applied for Field verification officer', '/jobs', 48)
    ]);
};

const demoUser = (role) => User.findOne({ _id: PEOPLE[role]._id, isDemo: true });

module.exports = { demoEnabled, resetDemo, demoUser, DEMO_PASSWORD, PEOPLE };
