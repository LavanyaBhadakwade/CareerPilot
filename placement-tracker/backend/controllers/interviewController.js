const Interview = require("../models/Interview");
const Application = require("../models/Application");

// GET all interviews
const getInterviews = async (req, res, next) => {
    try {
        const applications = await Application.find({
            user: req.userId
        });

        const applicationIds = applications.map(app => app._id);

        const interviews = await Interview.find({
            application: { $in: applicationIds }
        }).populate({
            path: "application",
            populate: {
                path: "job"
            }
        });

        res.json(interviews);
    } catch (error) {
        next(error);
    }
};

// GET one interview
const getInterview = async (req, res, next) => {
    try {
        const interview = await Interview.findById(req.params.id)
            .populate({
                path: "application",
                populate: {
                    path: "job"
                }
            });

        if (!interview) {
            return res.status(404).json({
                message: "Interview not found"
            });
        }

        const application = await Application.findOne({
            _id: interview.application._id,
            user: req.userId
        });

        if (!application) {
            return res.status(404).json({
                message: "Interview not found"
            });
        }

        res.json(interview);
    } catch (error) {
        next(error);
    }
};

// CREATE interview
const createInterview = async (req, res, next) => {
    try {
        const application = await Application.findOne({
            _id: req.body.application,
            user: req.userId
        });

        if (!application) {
            return res.status(404).json({
                message: "Application not found"
            });
        }

        const interview = await Interview.create(req.body);

        res.status(201).json({
            message: "Interview created successfully",
            interview: interview
        });
    } catch (error) {
        next(error);
    }
};

// UPDATE interview
const updateInterview = async (req, res, next) => {
    try {
        const interview = await Interview.findById(req.params.id);

        if (!interview) {
            return res.status(404).json({
                message: "Interview not found"
            });
        }

        const application = await Application.findOne({
            _id: interview.application,
            user: req.userId
        });

        if (!application) {
            return res.status(404).json({
                message: "Interview not found"
            });
        }

        const updatedInterview = await Interview.findByIdAndUpdate(
            req.params.id,
            req.body,
            {
                new: true,
                runValidators: true
            }
        );

        res.json({
            message: "Interview updated successfully",
            interview: updatedInterview
        });
    } catch (error) {
        next(error);
    }
};

// DELETE interview
const deleteInterview = async (req, res, next) => {
    try {
        const interview = await Interview.findById(req.params.id);

        if (!interview) {
            return res.status(404).json({
                message: "Interview not found"
            });
        }

        const application = await Application.findOne({
            _id: interview.application,
            user: req.userId
        });

        if (!application) {
            return res.status(404).json({
                message: "Interview not found"
            });
        }

        await Interview.findByIdAndDelete(req.params.id);

        res.json({
            message: "Interview deleted successfully",
            interview: interview
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getInterviews,
    getInterview,
    createInterview,
    updateInterview,
    deleteInterview
};