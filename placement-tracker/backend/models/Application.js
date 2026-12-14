const mongoose = require("mongoose");

const applicationSchema = new mongoose.Schema({
    user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
    },
    
    job: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Job",
        required: true
    },

    status: {
        type: String,
        enum: ["Applied", "OA", "Interview", "Selected", "Rejected"],
        default: "Applied"
    },

    appliedDate: {
        type: Date,
        default: Date.now
    },

    notes: {
        type: String
    }
});

const Application = mongoose.model("Application", applicationSchema);

module.exports = Application;