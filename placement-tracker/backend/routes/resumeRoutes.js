const express = require("express");
const multer = require("multer");
const authMiddleware = require("../middleware/authMiddleware");

const {
    uploadResume,
    getResume,
    deleteResume,
    getMatches,
    autoApply
} = require("../controllers/resumeController");

const router = express.Router();

// Keep the file in memory (we only need its text), max 5 MB
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }
});

// Turn multer errors (e.g. file too large) into normal JSON responses
const handleUpload = (req, res, next) => {
    upload.single("resume")(req, res, (err) => {
        if (err) {
            return res.status(400).json({
                message:
                    err.code === "LIMIT_FILE_SIZE"
                        ? "File is too large (max 5 MB)"
                        : err.message
            });
        }
        next();
    });
};

router.get("/", authMiddleware, getResume);

router.post("/", authMiddleware, handleUpload, uploadResume);

router.delete("/", authMiddleware, deleteResume);

router.get("/matches", authMiddleware, getMatches);

router.post("/auto-apply", authMiddleware, autoApply);

module.exports = router;
