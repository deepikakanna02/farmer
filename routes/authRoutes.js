const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { text, email, newPassword } = require('../validators');
const { protect } = require('../middleware/auth');
const { register, login, me, demoLogin, forgotPassword, resetPassword } = require('../controllers/authController');

router.post('/register', validate(
    text('name', 'Name', 80),
    email(),
    newPassword(),
    body('role').isIn(['farmer', 'buyer', 'representative']).withMessage('Choose farmer, buyer or representative'),
    body('contactNumber').optional({ values: 'falsy' }).isString().bail().trim()
        .matches(/^\+?[\d\s-]{7,20}$/).withMessage('Enter a valid phone number'),
    body('inviteCode').optional({ values: 'falsy' }).isString().withMessage('Invalid invite code')
), register);

router.post('/login', validate(
    email(),
    body('password').isString().notEmpty().withMessage('Password is required')
), login);

router.get('/me', protect, me);
router.post('/demo', validate(
    body('role').isIn(['farmer', 'buyer', 'representative']).withMessage('Choose farmer, buyer or representative')
), demoLogin);

router.post('/forgot-password', validate(email()), forgotPassword);
router.post('/reset-password/:token', validate(newPassword()), resetPassword);

module.exports = router;
