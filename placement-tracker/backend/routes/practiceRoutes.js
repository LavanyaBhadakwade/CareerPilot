const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { createRateLimiter } = require("../utils/rateLimit");

const {
    startSession, getSession, answerQuestion, skipQuestion, finishSession, deleteSession, getProgress
} = require("../controllers/practiceController");

const router = express.Router();

// Starting a session or submitting an answer may call the AI, so keep it bounded
const aiLimit = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 60,
    message: "Too many practice requests. Please wait a few minutes"
});

// fixed paths first, then "/:id"
router.get("/progress", authMiddleware, getProgress);
router.post("/start", authMiddleware, aiLimit, startSession);

router.get("/:id", authMiddleware, getSession);
router.post("/:id/answer", authMiddleware, aiLimit, answerQuestion);
router.post("/:id/skip", authMiddleware, skipQuestion);
router.post("/:id/finish", authMiddleware, finishSession);
router.delete("/:id", authMiddleware, deleteSession);

module.exports = router;
