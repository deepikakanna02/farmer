const router = require('express').Router();
const multer = require('multer');
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { text, positive, mongoId } = require('../validators');
const { createAd, getAds, getAdById, verifyAd } = require('../controllers/adController');

const upload = multer({ storage: multer.memoryStorage(), limits: { files: 4, fileSize: 5 * 1024 * 1024 } });

router.use(protect);

router.get('/', getAds);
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
router.get('/:id', validate(mongoId('id', 'listing id')), getAdById);
router.put('/:id/verify', authorize('representative'), validate(mongoId('id', 'listing id')), verifyAd);

module.exports = router;
