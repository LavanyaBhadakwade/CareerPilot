const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");

const {
    getApplications,
    getApplication,
    createApplication,
    updateApplication,
    deleteApplication
} = require("../controllers/applicationController");

const router = express.Router();

router.get("/", authMiddleware, getApplications);

router.get("/:id", authMiddleware, getApplication);

router.post("/", authMiddleware, createApplication);

router.put("/:id", authMiddleware, updateApplication);

router.delete("/:id", authMiddleware, deleteApplication);

module.exports = router;