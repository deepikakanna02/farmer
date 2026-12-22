const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { protect, authorize } = require('../middleware/auth');
const { text, mongoId } = require('../validators');
const {
    createJob, getJobs, getJobById, applyForJob,
    getApplicationsForJob, getMyApplications, updateApplicationStatus
} = require('../controllers/jobController');

const jobId = validate(mongoId('id', 'job id'));

router.use(protect);

router.get('/', getJobs);
router.post('/', authorize('representative'), validate(
    text('title', 'Job title', 120),
    text('companyName', 'Company name', 120),
    text('description', 'Description', 3000),
    text('salary', 'Salary', 80)
), createJob);
router.get('/my-applications', getMyApplications);
router.put('/applications/:applicationId', authorize('representative'), validate(
    mongoId('applicationId', 'application id'),
    body('status').isIn(['reviewed', 'accepted', 'rejected']).withMessage('Status must be reviewed, accepted or rejected')
), updateApplicationStatus);
router.get('/:id', jobId, getJobById);
router.post('/:id/apply', authorize('farmer', 'buyer'), jobId, applyForJob);
router.get('/:id/applications', authorize('representative'), jobId, getApplicationsForJob);

module.exports = router;
