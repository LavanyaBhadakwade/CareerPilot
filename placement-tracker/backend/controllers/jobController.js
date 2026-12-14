const Job = require("../models/Job");

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Only these fields can be set from the request body. This stops a request
// from overwriting `user`, `source`, `sourceKey` and other internal fields.
const EDITABLE_FIELDS = ["company", "role", "location", "description", "skills"];

const pickEditable = (body = {}) => {
    const data = {};

    for (const field of EDITABLE_FIELDS) {
        if (body[field] !== undefined) {
            data[field] = body[field];
        }
    }

    return data;
};

const getJobs = async (req, res, next) => {
    try {
        const { search, location } = req.query;

        // The tracker lists saved jobs only. Jobs created before the saved flag
        // existed have no value and count as saved.
        const filter = {
            user: req.userId,
            saved: { $ne: false }
        };

        if (search) {
            filter.$or = [
                { company: { $regex: escapeRegex(search), $options: "i" } },
                { role: { $regex: escapeRegex(search), $options: "i" } }
            ];
        }

        if (location) {
            filter.location = { $regex: escapeRegex(location), $options: "i" };
        }

        const jobs = await Job.find(filter);

        res.json(jobs);
    } catch (error) {
        next(error);
    }
};

const getJob = async (req, res, next) => {
    try {
        const job = await Job.findOne({
            _id: req.params.id,
            user: req.userId
        });

        if (!job) {
            return res.status(404).json({
                message: "Job not found"
            });
        }

        res.json(job);
    } catch (error) {
        next(error);
    }
};

const createJob = async (req, res, next) => {
    try {
        const job = await Job.create({
            ...pickEditable(req.body),
            user: req.userId
        });

        res.status(201).json({
            message: "Job created successfully",
            job: job
        });
    } catch (error) {
        next(error);
    }
};

const updateJob = async (req, res, next) => {
    try {
        const existing = await Job.findOne({
            _id: req.params.id,
            user: req.userId
        });

        if (existing && existing.source && existing.source !== "manual") {
            return res.status(400).json({
                message: "Imported jobs are managed by their source and can't be edited"
            });
        }

        const job = await Job.findOneAndUpdate(
            {
                _id: req.params.id,
                user: req.userId
            },
            pickEditable(req.body),
            {
                new: true,
                runValidators: true
            }
        );

        if (!job) {
            return res.status(404).json({
                message: "Job not found"
            });
        }

        res.json({
            message: "Job updated successfully",
            job: job
        });
    } catch (error) {
        next(error);
    }
};

const deleteJob = async (req, res, next) => {
    try {
        const job = await Job.findOneAndDelete({
            _id: req.params.id,
            user: req.userId
        });

        if (!job) {
            return res.status(404).json({
                message: "Job not found"
            });
        }

        res.json({
            message: "Job deleted successfully",
            job: job
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    getJobs,
    getJob,
    createJob,
    updateJob,
    deleteJob
};