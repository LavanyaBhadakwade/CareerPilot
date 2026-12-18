require("dotenv").config();
const mongoose = require("mongoose");
const express = require("express");

const jobRoutes = require("./routes/jobRoutes");
const applicationRoutes = require("./routes/applicationRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const authRoutes = require("./routes/authRoutes");
const errorMiddleware = require("./middleware/errorMiddleware");
const dashboardRoutes = require("./routes/dashboardRoutes");
const resumeRoutes = require("./routes/resumeRoutes");
const practiceRoutes = require("./routes/practiceRoutes");
const { startScheduler } = require("./services/jobs/jobSyncService");
const cors = require("cors");

const app = express();

app.use(express.json());       //Main Route

app.get("/", (req, res) => {
    res.send("Placement Tracker app is running!");
});

//MIDDLEWARE
app.use(cors());
app.use("/api/jobs", jobRoutes);
app.use("/api/applications", applicationRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/practice", practiceRoutes);
app.use(errorMiddleware);

//MongoDB connection
mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("MongoDB connected");
        startScheduler();
    })
    .catch((err) => {
        console.log("MongoDB connection error:", err);
    });


// Listen to PORT
app.listen(5000, () => {
    console.log("Server started on port 5000");
});