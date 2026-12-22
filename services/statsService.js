const Advertisement = require('../models/Advertisement');
const Offer = require('../models/Offer');
const Order = require('../models/Order');

const MONTHS = 6;

/** The last six months as "2026-07" ... in India's time zone, so charts show empty months too. */
const recentMonths = (now = new Date()) => {
    const [year, month] = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).split('-').map(Number);
    return Array.from({ length: MONTHS }, (_, i) => new Date(Date.UTC(year, month - MONTHS + i, 1)).toISOString().slice(0, 7));
};

const monthOf = { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'Asia/Kolkata' } };

const fill = (months, rows) => {
    const byMonth = new Map(rows.map((r) => [r._id, r]));
    return months.map((month) => ({ month, value: byMonth.get(month)?.value || 0, count: byMonth.get(month)?.count || 0 }));
};

const MAX_SERIES = 4;

/** Rows of { _id: { month, label }, value } as chart series, biggest first. Small ones become "Other". */
const toSeries = (months, rows) => {
    const series = new Map();
    for (const { _id: { month, label }, value } of rows) {
        if (!months.includes(month)) continue;
        if (!series.has(label)) series.set(label, months.map(() => 0));
        series.get(label)[months.indexOf(month)] += value;
    }
    const total = (values) => values.reduce((a, b) => a + b, 0);
    const all = [...series].map(([label, values]) => ({ label, values }))
        .sort((a, b) => total(b.values) - total(a.values) || a.label.localeCompare(b.label));
    if (all.length <= MAX_SERIES + 1) return all;
    const other = months.map((_, i) => total(all.slice(MAX_SERIES).map((s) => s.values[i])));
    return [...all.slice(0, MAX_SERIES), { label: 'Other', values: other }];
};

const toCounts = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));

/** Money, crops and offer results for a farmer or a buyer. */
const tradeStats = async (user) => {
    const months = recentMonths();
    const since = new Date(`${months[0]}-01T00:00:00+05:30`);
    const mine = { [user.role === 'farmer' ? 'farmerId' : 'buyerId']: user._id, status: { $ne: 'cancelled' } };
    const offerFilter = user.role === 'farmer'
        ? { adId: { $in: await Advertisement.distinct('_id', { farmerId: user._id }) } }
        : { buyerId: user._id };

    const [[facets], offers] = await Promise.all([
        Order.aggregate([
            { $match: mine },
            {
                $facet: {
                    totals: [{ $group: { _id: null, value: { $sum: '$total' }, kg: { $sum: '$quantity' }, count: { $sum: 1 } } }],
                    byMonth: [
                        { $match: { createdAt: { $gte: since } } },
                        { $group: { _id: monthOf, value: { $sum: '$total' }, count: { $sum: 1 } } }
                    ],
                    cropsByMonth: [
                        { $match: { createdAt: { $gte: since } } },
                        { $group: { _id: { month: monthOf, label: '$cropName' }, value: { $sum: '$total' } } }
                    ],
                    byCrop: [
                        { $group: { _id: '$cropName', value: { $sum: '$total' }, kg: { $sum: '$quantity' } } },
                        { $sort: { value: -1 } }, { $limit: 6 }
                    ]
                }
            }
        ]),
        Offer.aggregate([{ $match: offerFilter }, { $group: { _id: '$status', count: { $sum: 1 } } }])
    ]);
    const totals = facets.totals[0] || { value: 0, kg: 0, count: 0 };
    return {
        totals: { value: totals.value, kg: totals.kg, orders: totals.count },
        byMonth: fill(months, facets.byMonth),
        series: toSeries(months, facets.cropsByMonth),
        byCrop: facets.byCrop.map((c) => ({ label: c._id, value: c.value, kg: c.kg })),
        offers: toCounts(offers)
    };
};

/** What a representative needs: how much is waiting and where listings come from. */
const verificationStats = async (user) => {
    const months = recentMonths();
    const since = new Date(`${months[0]}-01T00:00:00+05:30`);
    const listingStatus = { $cond: ['$isVerified', 'verified', { $cond: [{ $ifNull: ['$rejectionReason', false] }, 'rejected', 'waiting'] }] };
    const [[facets], verifiedByMe] = await Promise.all([
        Advertisement.aggregate([{
            $facet: {
                byStatus: [{
                    $group: { _id: listingStatus, count: { $sum: 1 } }
                }],
                statusByMonth: [
                    { $match: { createdAt: { $gte: since } } },
                    { $group: { _id: { month: monthOf, label: listingStatus }, value: { $sum: 1 } } }
                ],
                byMonth: [{ $match: { createdAt: { $gte: since } } }, { $group: { _id: monthOf, value: { $sum: 1 } } }],
                byState: [
                    { $group: { _id: '$farmLocation.state', value: { $sum: 1 } } }, { $sort: { value: -1 } }, { $limit: 6 }
                ]
            }
        }]),
        Advertisement.countDocuments({ verifiedBy: user._id })
    ]);
    const { waiting = 0, verified = 0, rejected = 0 } = toCounts(facets.byStatus);
    return {
        totals: { waiting, verified, rejected, verifiedByMe },
        byMonth: fill(months, facets.byMonth),
        series: toSeries(months, facets.statusByMonth),
        byState: facets.byState.map((s) => ({ label: s._id, value: s.value }))
    };
};

const statsFor = (user) => (user.role === 'representative' ? verificationStats(user) : tradeStats(user));

/** What other verified listings of the same crop cost, so both sides can judge an offer. */
const priceInsight = async (ad) => {
    const [row] = await Advertisement.aggregate([
        { $match: { crop: ad.crop, isVerified: true, isActive: true, _id: { $ne: ad._id } } },
        { $group: { _id: null, average: { $avg: '$pricePerKg' }, lowest: { $min: '$pricePerKg' }, highest: { $max: '$pricePerKg' }, listings: { $sum: 1 } } }
    ]);
    if (!row) return null;
    return { average: Math.round(row.average * 100) / 100, lowest: row.lowest, highest: row.highest, listings: row.listings };
};

module.exports = { statsFor, priceInsight, recentMonths, toSeries };
