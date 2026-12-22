const router = require('express').Router();
const multer = require('multer');
const { body, query } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { text, positive, mongoId } = require('../validators');
const {
    createAd, getAds, getStates, getAdById, updateAd, verifyAd, rejectAd
} = require('../controllers/adController');

const upload = multer({ storage: multer.memoryStorage(), limits: { files: 4, fileSize: 5 * 1024 * 1024 } });
const adId = mongoId('id', 'listing id');
const optional = { values: /** @type {const} */ ('falsy') };
const price = (name) => query(name).optional(optional).isFloat({ min: 0 }).withMessage('Prices must be numbers').toFloat();

router.use(protect);

router.get('/', validate(
    query('q').optional(optional).isString().bail().isLength({ max: 100 }).withMessage('Search is too long'),
    query('state').optional(optional).isString().withMessage('Invalid state'),
    query('status').optional(optional).isIn(['waiting', 'verified', 'rejected', 'closed']).withMessage('Unknown status'),
    price('minPrice'), price('maxPrice'),
    query('sort').optional(optional).isIn(['newest', 'price-low', 'price-high', 'harvest']).withMessage('Unknown sort order'),
    query('page').optional(optional).isInt({ min: 1, max: 1000 }).withMessage('Invalid page').toInt()
), getAds);
router.get('/states', getStates);
router.post('/', authorize('farmer'), upload.array('images', 4), validate(
    text('cropName', 'Crop name', 80),
    positive('quantity', 'Quantity', 1e7),
    positive('pricePerKg', 'Price per kg', 1e6),
    body('harvestTime').isISO8601().withMessage('Enter a valid harvest date'),
    text('village', 'Village', 80),
    text('district', 'District', 80),
    text('state', 'State', 80),
    text('description', 'Description', 2000)
), createAd);
router.get('/:id', validate(adId), getAdById);
router.patch('/:id', authorize('farmer'), validate(
    adId,
    positive('pricePerKg', 'Price per kg', 1e6).optional(),
    body('availableQuantity').optional().isFloat({ min: 0, max: 1e7 }).withMessage('Quantity must be 0 or more').toFloat(),
    text('description', 'Description', 2000).optional(),
    body('isActive').optional().isBoolean({ strict: true }).withMessage('isActive must be true or false')
), updateAd);
router.put('/:id/verify', authorize('representative'), validate(adId), verifyAd);
router.put('/:id/reject', authorize('representative'), validate(adId, text('reason', 'Reason', 300)), rejectAd);

module.exports = router;
