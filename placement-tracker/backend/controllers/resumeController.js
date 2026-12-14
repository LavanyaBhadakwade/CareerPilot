const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");

const Resume = require("../models/Resume");
const Job = require("../models/Job");
const Application = require("../models/Application");

const {
    extractSkills,
    extractRoles,
    roleFamiliesForTitle
} = require("../utils/skillExtractor");
const { matchJobs } = require("../utils/jobMatcher");
const { analyzeWithAI } = require("../utils/aiAnalyzer");
const { analyzeResume } = require("../utils/resumeAnalyzer");

const DEFAULT_MIN_SCORE = 50;

// Fetched listings can number in the hundreds, so a single preview/auto-apply
// is capped to the best matches.
const MAX_MATCHES = 50;
const MAX_CANDIDATES = 3000;

// ---------- helpers ----------

const readResumeText = async (file) => {
    const name = file.originalname.toLowerCase();

    if (name.endsWith(".pdf")) {
        const parser = new PDFParse({ data: file.buffer });

        try {
            const result = await parser.getText();
            return result.text;
        } finally {
            await parser.destroy();
        }
    }

    if (name.endsWith(".docx")) {
        const result = await mammoth.extractRawText({ buffer: file.buffer });
        return result.value;
    }

    if (name.endsWith(".txt")) {
        return file.buffer.toString("utf8");
    }

    return null;
};

const parseMinScore = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : DEFAULT_MIN_SCORE;
};

// Open jobs the user has not applied to yet: saved jobs plus fetched
// (discovered) listings. Closed/expired jobs are never suggested.
const getUnappliedJobs = async (userId) => {
    const applied = await Application.find({ user: userId }).select("job");
    const appliedIds = new Set(applied.map((a) => String(a.job)));
    const jobs = await Job.find({
        user: userId,
        status: { $ne: "expired" }
    }).limit(MAX_CANDIDATES);

    return jobs.filter((job) => !appliedIds.has(String(job._id)));
};

const toMatchDto = (m) => ({
    jobId: m.job._id,
    company: m.job.company,
    role: m.job.role,
    location: m.job.location,
    score: m.score,
    matchedSkills: m.matchedSkills,
    missingSkills: m.missingSkills,
    roleFit: m.roleFit,
    source: m.job.source || "manual",
    applyUrl: m.job.applyUrl || null,
    saved: m.job.saved !== false
});

// ---------- handlers ----------

const uploadResume = async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Please upload a PDF, DOCX or TXT resume"
            });
        }

        const text = await readResumeText(req.file);

        if (text === null) {
            return res.status(400).json({
                message: "Unsupported file type. Use PDF, DOCX or TXT"
            });
        }

        if (!text || text.trim().length < 50) {
            return res.status(400).json({
                message:
                    "Could not read any text from this file. " +
                    "If it is a scanned image, upload a text-based PDF or DOCX instead"
            });
        }

        // Offline keyword pass (always runs)
        let skills = extractSkills(text);
        let roles = extractRoles(text, skills);
        let summary = "";
        let analyzedBy = "keywords";

        // Optional AI pass, merged on top
        const ai = await analyzeWithAI(text);

        if (ai) {
            const aiCanonical = extractSkills(ai.skills.join(", "));
            const aiRoles = ai.roles.flatMap(roleFamiliesForTitle);

            skills = [...new Set([...skills, ...aiCanonical, ...ai.skills])];
            roles = [...new Set([...roles, ...aiRoles])];
            summary = ai.summary;
            analyzedBy = "ai";
        }

        const resume = await Resume.findOneAndUpdate(
            { user: req.userId },
            {
                fileName: req.file.originalname,
                text,
                skills,
                roles,
                summary,
                analyzedBy,
                uploadedAt: new Date()
            },
            { new: true, upsert: true, runValidators: true }
        );

        res.status(201).json({
            message: "Resume analyzed successfully",
            resume: {
                fileName: resume.fileName,
                skills: resume.skills,
                roles: resume.roles,
                summary: resume.summary,
                analyzedBy: resume.analyzedBy,
                uploadedAt: resume.uploadedAt,
                analysis: analyzeResume(resume.text, resume.skills, resume.roles)
            }
        });
    } catch (error) {
        next(error);
    }
};

const getResume = async (req, res, next) => {
    try {
        const resume = await Resume.findOne({ user: req.userId });

        if (!resume) {
            return res.json(null);
        }

        // The stored text is analysed on the fly, so older resumes get a report too
        const { text, ...rest } = resume.toObject();

        res.json({ ...rest, analysis: analyzeResume(text, rest.skills, rest.roles) });
    } catch (error) {
        next(error);
    }
};

const deleteResume = async (req, res, next) => {
    try {
        await Resume.findOneAndDelete({ user: req.userId });

        res.json({ message: "Resume deleted" });
    } catch (error) {
        next(error);
    }
};

// Preview: which not-yet-applied jobs match the resume? (nothing is created)
const getMatches = async (req, res, next) => {
    try {
        const resume = await Resume.findOne({ user: req.userId });

        if (!resume) {
            return res.status(400).json({
                message: "Upload your resume first"
            });
        }

        const minScore = parseMinScore(req.query.minScore);
        const jobs = await getUnappliedJobs(req.userId);
        const matches = matchJobs(jobs, resume)
            .filter((m) => m.score >= minScore)
            .slice(0, MAX_MATCHES)
            .map(toMatchDto);

        res.json({ minScore, matches });
    } catch (error) {
        next(error);
    }
};

// Create Application records for matching jobs.
// Body: { minScore?: number, jobIds?: string[] }  (jobIds = the ones the user ticked)
const autoApply = async (req, res, next) => {
    try {
        const resume = await Resume.findOne({ user: req.userId });

        if (!resume) {
            return res.status(400).json({
                message: "Upload your resume first"
            });
        }

        const minScore = parseMinScore(req.body.minScore);
        const selected = Array.isArray(req.body.jobIds)
            ? new Set(req.body.jobIds.map(String))
            : null;

        const jobs = await getUnappliedJobs(req.userId);

        const toApply = matchJobs(jobs, resume)
            .filter(
                (m) =>
                    m.score >= minScore &&
                    (!selected || selected.has(String(m.job._id)))
            )
            .slice(0, MAX_MATCHES);

        if (toApply.length === 0) {
            return res.json({
                message: "No matching jobs to apply to",
                applied: []
            });
        }

        const created = await Application.insertMany(
            toApply.map((m) => ({
                user: req.userId,
                job: m.job._id,
                status: "Applied",
                notes:
                    `Auto-applied from resume match (${m.score}%)` +
                    (m.matchedSkills.length
                        ? `. Matched: ${m.matchedSkills.join(", ")}`
                        : "")
            }))
        );

        // Applying keeps a fetched listing in the user's saved jobs
        await Job.updateMany(
            { user: req.userId, _id: { $in: toApply.map((m) => m.job._id) } },
            { $set: { saved: true } }
        );

        res.status(201).json({
            message: `Created ${created.length} application(s)`,
            applied: toApply.map(toMatchDto)
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    uploadResume,
    getResume,
    deleteResume,
    getMatches,
    autoApply
};
