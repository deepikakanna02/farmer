const Job = require('../models/Job');
const JobApplication = require('../models/JobApplication');
const { notify } = require('../services/notificationService');
const { ApiError, asyncHandler, ok } = require('../utils/http');

exports.createJob = asyncHandler(async (req, res) => {
    const { title, companyName, description, salary } = req.body;
    const job = await Job.create({ title, companyName, description, salary, createdBy: req.user._id });
    await job.populate('createdBy', 'name');
    ok(res, job, 'Job posted', 201);
});

exports.getJobs = asyncHandler(async (req, res) => {
    ok(res, await Job.find().populate('createdBy', 'name').sort({ createdAt: -1 }));
});

exports.getJobById = asyncHandler(async (req, res) => {
    const job = await Job.findById(req.params.id).populate('createdBy', 'name');
    if (!job) throw new ApiError(404, 'Job not found');
    ok(res, job);
});

exports.applyForJob = asyncHandler(async (req, res) => {
    const job = await Job.findById(req.params.id);
    if (!job) throw new ApiError(404, 'Job not found');
    // The unique index on (job, applicant) decides, so a double click cannot create two applications.
    const application = await JobApplication.create({ jobId: req.params.id, applicantId: req.user._id })
        .catch((err) => {
            throw err.code === 11000 ? new ApiError(409, 'You have already applied for this job') : err;
        });
    await notify(req.app.get('socketio'), job.createdBy, { type: 'job', link: '/jobs', text: `${req.user.name} applied for ${job.title}` });
    ok(res, application, 'Application sent', 201);
});

const ownedJob = async (jobId, user) => {
    const job = await Job.findById(jobId);
    if (!job) throw new ApiError(404, 'Job not found');
    if (!job.createdBy.equals(user._id)) throw new ApiError(403, 'Only the person who posted this job can do this');
    return job;
};

exports.getApplicationsForJob = asyncHandler(async (req, res) => {
    await ownedJob(req.params.id, req.user);
    ok(res, await JobApplication.find({ jobId: req.params.id })
        .sort({ createdAt: -1 })
        .populate('applicantId', 'name email contactNumber role'));
});

exports.getMyApplications = asyncHandler(async (req, res) => {
    ok(res, await JobApplication.find({ applicantId: req.user._id })
        .sort({ createdAt: -1 })
        .populate('jobId', 'title companyName salary'));
});

exports.updateApplicationStatus = asyncHandler(async (req, res) => {
    const application = await JobApplication.findById(req.params.applicationId);
    if (!application) throw new ApiError(404, 'Application not found');
    const job = await ownedJob(application.jobId, req.user);
    application.status = req.body.status;
    await application.save();
    await notify(req.app.get('socketio'), application.applicantId, {
        type: 'job', link: '/jobs', text: `Your application for ${job.title} was ${application.status}`
    });
    ok(res, application, `Application marked as ${application.status}`);
});
