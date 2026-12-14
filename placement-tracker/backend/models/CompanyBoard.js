const mongoose = require("mongoose");

// A company career page (Greenhouse / Lever / Ashby board) the user follows.
const companyBoardSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    provider: {
        type: String,
        enum: ["greenhouse", "lever", "ashby"],
        required: true
    },

    // The board slug, e.g. "stripe" in boards.greenhouse.io/stripe
    token: {
        type: String,
        required: true
    },

    // Lever's API has no company display name, so we keep one ourselves
    companyName: {
        type: String,
        required: true
    },

    // Lever boards can live on the EU API host
    region: {
        type: String,
        enum: ["global", "eu"],
        default: "global"
    },

    lastSyncedAt: Date,

    lastStatus: {
        type: String,
        enum: ["never", "ok", "error"],
        default: "never"
    },

    lastError: String,

    jobCount: {
        type: Number,
        default: 0
    }
}, { timestamps: true });

companyBoardSchema.index({ user: 1, provider: 1, token: 1 }, { unique: true });

module.exports = mongoose.model("CompanyBoard", companyBoardSchema);
