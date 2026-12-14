const Application = require("../models/Application");
const Job = require("../models/Job");

const getApplications = async (req, res, next) => {
    try {
        const { status } = req.query;

        const filter = {
            user: req.userId
        };

        if (status) {
            filter.status = status;
        }

        const applications = await Application.find(filter)
            .populate("job");

        res.json(applications);
    } catch (error) {
        next(error);
    }
};

const getApplication = async (req, res, next) => {
    try {
        const application = await Application.findOne({
            _id: req.params.id,
            user: req.userId
        }).populate("job");

        if (!application) {
            return res.status(404).json({
                message: "Application not found"
            });
        }

        res.json(application);
    } catch (error) {
        next(error);
    }
};

const createApplication = async (req, res, next) => {
    try {
        // The job must belong to this user
        const job = await Job.findOne({
            _id: req.body.job,
            user: req.userId
        });

        if (!job) {
            return res.status(404).json({
                message: "Job not found"
            });
        }

        const application = await Application.create({
            ...req.body,
            user: req.userId
        });

        // Tracking an application keeps the job in the user's saved jobs
        if (job.saved === false) {
            job.saved = true;
            await job.save();
        }

        res.status(201).json({
            message: "Application created successfully",
            application: application
        });
    } catch (error) {
        next(error);
    }
};

const updateApplication = async (req, res, next) => {
    try {
        const application = await Application.findOneAndUpdate(
            {
                _id: req.params.id,
                user: req.userId
            },
            req.body,
            {
                new: true,
                runValidators: true
            }
        );

        if (!application) {
            return res.status(404).json({
                message: "Application not found"
            });
        }

        res.json({
            message: "Application updated successfully",
            application: application
        });
    } catch (error) {
        next(error);
    }
};

const deleteApplication = async (req, res, next) => {
    try {
        const application = await Application.findOneAndDelete({
            _id: req.params.id,
            user: req.userId
        });

        if (!application) {
            return res.status(404).json({
                message: "Application not found"
            });
        }

        res.json({
            message: "Application deleted successfully",
            application: application
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getApplications,
    getApplication,
    createApplication,
    updateApplication,
    deleteApplication
};