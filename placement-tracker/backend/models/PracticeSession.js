const mongoose = require("mongoose");

const feedbackSchema = new mongoose.Schema({
    score: Number,
    summary: String,
    strengths: [String],
    improvements: [String],
    idealPoints: [String],
    method: { type: String, enum: ["ai", "quick-check"] }
}, { _id: false });

const questionSchema = new mongoose.Schema({
    text: { type: String, required: true },
    type: { type: String, enum: ["technical", "project", "gap", "behavioral", "hr"] },
    topic: String,
    keywords: [String],
    tip: String,
    answer: String,
    skipped: Boolean,
    feedback: feedbackSchema,
    answeredAt: Date
}, { _id: false });

// One practice attempt for one job and one interview round
const practiceSessionSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: "Job", required: true },

    // snapshot, so history still reads well if the job is later deleted
    company: String,
    jobTitle: String,

    round: { type: String, enum: ["technical", "behavioral", "hr", "mixed"], required: true },
    level: { type: String, enum: ["fresher", "junior", "mid", "senior"], required: true },
    generatedBy: { type: String, enum: ["ai", "template"], default: "template" },

    status: { type: String, enum: ["in_progress", "completed"], default: "in_progress" },
    questions: [questionSchema],

    overallScore: Number,
    summary: {
        strengths: [String],
        improvements: [String],
        byTopic: [{ topic: String, score: Number, count: Number, _id: false }]
    },
    completedAt: Date
}, { timestamps: true });

practiceSessionSchema.index({ user: 1, job: 1, round: 1, status: 1, completedAt: -1 });

module.exports = mongoose.model("PracticeSession", practiceSessionSchema);
