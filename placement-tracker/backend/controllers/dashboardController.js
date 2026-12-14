const Job = require("../models/Job");
const Application = require("../models/Application");
const Interview = require("../models/Interview");
const User = require("../models/User");

const getDashboardStats = async (req, res, next) => {
    try {
        const userId = req.userId;

        const totalJobs = await Job.countDocuments({
            user: userId,
            saved: { $ne: false }
        });

        const totalApplications = await Application.countDocuments({
            user: userId
        });

        const applied = await Application.countDocuments({
            user: userId,
            status: "Applied"
        });

        const oa = await Application.countDocuments({
            user: userId,
            status: "OA"
        });

        const interviewApplications = await Application.countDocuments({
            user: userId,
            status: "Interview"
        });

        const selected = await Application.countDocuments({
            user: userId,
            status: "Selected"
        });

        const rejected = await Application.countDocuments({
            user: userId,
            status: "Rejected"
        });

        const applications = await Application.find({
            user: userId
        }).select("_id");

        const applicationIds = applications.map(
            application => application._id
        );

        const totalInterviews = await Interview.countDocuments({
            application: { $in: applicationIds }
        });

        // Used by the dashboard to greet the logged-in user by name
        const user = await User.findById(userId).select("name");

        res.json({
            userName: user ? user.name : "",
            totalJobs,
            totalApplications,
            totalInterviews,
            applicationsByStatus: {
                Applied: applied,
                OA: oa,
                Interview: interviewApplications,
                Selected: selected,
                Rejected: rejected
            }
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
    getDashboardStats
};