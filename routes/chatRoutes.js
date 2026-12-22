const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { mongoId, bodyId } = require('../validators');
const { createOrGetChat, getChat, addMessage, getUserChats } = require('../controllers/chatController');

router.use(protect);

router.get('/', getUserChats);
router.post('/', validate(
    bodyId('otherUserId', 'The other person'),
    body('adId').optional({ values: 'falsy' }).isString().bail().isMongoId().withMessage('Invalid listing id')
), createOrGetChat);
router.post('/message', validate(bodyId('conversationId', 'Conversation id')), addMessage);
router.get('/:conversationId', validate(mongoId('conversationId', 'conversation id')), getChat);

module.exports = router;
