const mongoose = require("mongoose");

const interviewSchema = new mongoose.Schema({
    application: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Application",
        required: true
    },

    date: {
        type: Date,
        required: true
    },

    type: {
        type: String,
        enum: ["OA", "Technical", "HR", "Managerial"],
        required: true
    },

    status: {
        type: String,
        enum: ["Scheduled", "Completed", "Cancelled"],
        default: "Scheduled"
    },

    notes: {
        type: String
    }
});

const Interview = mongoose.model("Interview", interviewSchema);

module.exports = Interview;