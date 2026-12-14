const mongoose = require("mongoose");

// One resume per user (re-uploading replaces the previous one)
const resumeSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true
    },

    fileName: {
        type: String
    },

    text: {
        type: String,
        required: true
    },

    skills: [String],

    roles: [String],

    summary: {
        type: String
    },

    analyzedBy: {
        type: String,
        enum: ["keywords", "ai"],
        default: "keywords"
    },

    uploadedAt: {
        type: Date,
        default: Date.now
    }
});

const Resume = mongoose.model("Resume", resumeSchema);

module.exports = Resume;
