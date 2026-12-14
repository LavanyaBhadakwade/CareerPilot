const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");

const {
    getJobs,
    getJob,
    createJob,
    updateJob,
    deleteJob
} = require("../controllers/jobController");

const {
    getSources,
    fetchJobs,
    discoverJobs,
    saveJob,
    unsaveJob,
    listBoards,
    addBoard,
    removeBoard,
    refreshJobs,
    syncJobs
} = require("../controllers/externalJobController");

const { createRateLimiter } = require("../utils/rateLimit");

const router = express.Router();

// Anything that calls an outside API is limited per user
const externalLimit = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    max: 30,
    message: "Too many job fetches. Please wait a few minutes"
});

router.get("/", authMiddleware, getJobs);

// Real-world job data. These fixed paths must stay above "/:id".
router.get("/sources", authMiddleware, getSources);
router.get("/discover", authMiddleware, discoverJobs);
router.post("/fetch", authMiddleware, externalLimit, fetchJobs);
router.post("/refresh", authMiddleware, externalLimit, refreshJobs);
router.post("/sync", authMiddleware, externalLimit, syncJobs);
router.get("/boards", authMiddleware, listBoards);
router.post("/boards", authMiddleware, externalLimit, addBoard);
router.delete("/boards/:id", authMiddleware, removeBoard);

router.get("/:id", authMiddleware, getJob);

router.post("/", authMiddleware, createJob);

router.post("/:id/save", authMiddleware, saveJob);

router.delete("/:id/save", authMiddleware, unsaveJob);

router.put("/:id", authMiddleware, updateJob);

router.delete("/:id", authMiddleware, deleteJob);

module.exports = router;