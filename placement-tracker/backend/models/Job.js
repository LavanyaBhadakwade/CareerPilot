const mongoose = require("mongoose");

// Single-nested sub-documents (no _id). They can be null/absent for jobs
// where the source does not provide the information.
const salarySchema = new mongoose.Schema({
    min: Number,
    max: Number,
    currency: String,                       // ISO code, e.g. "INR", "USD"
    period: {
        type: String,
        enum: ["hourly", "daily", "weekly", "monthly", "yearly"]
    },                                      // null when the source does not say
    annualMin: Number,                      // derived, only when period is known
    annualMax: Number,
    isEstimated: { type: Boolean, default: false },   // e.g. Adzuna predicted salary
    text: String                            // human readable summary from the source
}, { _id: false });

const experienceSchema = new mongoose.Schema({
    text: String,
    minYears: Number,
    maxYears: Number
}, { _id: false });

const jobSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    company: {
        type: String,
        required: true
    },

    role: {
        type: String,
        required: true
    },

    location: {
        type: String
    },

    description: {
        type: String
    },

    skills: [String],

    // ---- Real-world job data (all optional, so manual jobs are unaffected) ----

    // "manual" for jobs typed in by the user (also assumed when the field is missing)
    source: {
        type: String,
        enum: ["manual", "adzuna", "greenhouse", "lever", "ashby"],
        default: "manual"
    },

    externalId: String,

    // `${user}:${source}:${externalId}` - only set for imported jobs, so the sparse
    // unique index below prevents duplicate imports without touching manual jobs.
    sourceKey: String,

    // Which board/search the job came from, e.g. "greenhouse:stripe", "adzuna:in"
    boardKey: String,

    // Hash of company + title + city, used to spot the same job across sources
    fingerprint: String,

    applyUrl: String,
    department: String,

    employmentType: {
        type: String,
        enum: ["full_time", "part_time", "contract", "internship", "temporary", "other"]
    },

    workplaceType: {
        type: String,
        enum: ["remote", "hybrid", "onsite"]
    },

    salary: salarySchema,
    experience: experienceSchema,

    postedAt: Date,
    deadline: Date,

    descriptionTruncated: Boolean,

    // Imported jobs start as "discovered" (saved: false). Manual jobs and
    // pre-existing documents (no field) are treated as saved.
    saved: {
        type: Boolean,
        default: true
    },

    status: {
        type: String,
        enum: ["active", "expired"],
        default: "active"
    },

    expiredAt: Date,
    expiredReason: String,
    lastSeenAt: Date
}, { timestamps: true });

jobSchema.index({ sourceKey: 1 }, { unique: true, sparse: true });
jobSchema.index({ user: 1, saved: 1, status: 1 });
jobSchema.index({ user: 1, fingerprint: 1 });
jobSchema.index({ user: 1, boardKey: 1 });

const Job = mongoose.model("Job", jobSchema);

module.exports = Job;
