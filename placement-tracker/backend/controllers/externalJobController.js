const Job = require("../models/Job");
const Application = require("../models/Application");
const CompanyBoard = require("../models/CompanyBoard");

const { adzuna, BOARD_PROVIDERS, parseBoardInput } = require("../services/jobs/providers");
const { ProviderError } = require("../services/jobs/errors");
const { prettifyToken } = require("../services/jobs/normalizer");
const sync = require("../services/jobs/jobSyncService");
const { searchJobs } = require("../services/jobs/jobSearchService");
const { suggestions } = require("../config/jobSources");

// Provider failures are expected conditions (bad key, unknown board, rate limit),
// so they become clear JSON errors instead of generic 500s.
const STATUS_FOR_KIND = {
    not_found: 404,
    auth: 502,
    rate_limited: 429,
    timeout: 504,
    network: 502,
    server: 502,
    bad_request: 400,
    bad_response: 502,
    not_configured: 503
};

const sendProviderError = (res, error) =>
    res.status(STATUS_FOR_KIND[error.kind] || 502).json({
        message: error.message,
        kind: error.kind
    });

const guard = (handler) => async (req, res, next) => {
    try {
        await handler(req, res, next);
    } catch (error) {
        if (error instanceof ProviderError) {
            return sendProviderError(res, error);
        }

        next(error);
    }
};

const toInt = (value, min, max, fallback) => {
    const n = parseInt(value, 10);

    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

// ---------- sources ----------

const getSources = guard(async (req, res) => {
    res.json({
        aggregators: [{
            id: "adzuna",
            label: "Adzuna",
            configured: adzuna.isConfigured(),
            defaultCountry: process.env.ADZUNA_COUNTRY || "in",
            countries: Object.entries(adzuna.COUNTRIES).map(([code, c]) => ({
                code, name: c.name, currency: c.currency
            }))
        }],
        boardProviders: Object.keys(BOARD_PROVIDERS),
        suggestions
    });
});

// ---------- fetch from Adzuna ----------

const fetchJobs = guard(async (req, res) => {
    const b = req.body || {};
    const what = String(b.what || "").trim().slice(0, 100);
    const where = String(b.where || "").trim().slice(0, 100);

    if (!what && !where) {
        return res.status(400).json({ message: "Enter a job title/keywords or a location" });
    }

    const result = await sync.fetchFromAdzuna(req.userId, {
        what,
        where,
        country: b.country ? String(b.country).toLowerCase() : undefined,
        page: toInt(b.page, 1, 20, 1),
        resultsPerPage: toInt(b.resultsPerPage, 1, 50, 30),
        maxDaysOld: b.maxDaysOld ? toInt(b.maxDaysOld, 1, 365, undefined) : undefined,
        salaryMin: b.salaryMin ? toInt(b.salaryMin, 1, 100000000, undefined) : undefined,
        fullTime: b.fullTime === true,
        sortBy: ["date", "relevance", "salary"].includes(b.sortBy) ? b.sortBy : "date"
    });

    res.json({
        message: `Fetched ${result.fetched} job(s): ${result.inserted} new, ${result.updated} updated`,
        fetched: result.fetched,
        inserted: result.inserted,
        updated: result.updated,
        skippedDuplicates: result.skippedDuplicates,
        totalAvailable: result.totalAvailable,
        jobIds: result.jobs.map((j) => j._id)
    });
});

// ---------- search / discover ----------

const discoverJobs = guard(async (req, res) => {
    res.json(await searchJobs(req.userId, req.query));
});

// ---------- save / unsave ----------

const saveJob = guard(async (req, res) => {
    const job = await Job.findOneAndUpdate(
        { _id: req.params.id, user: req.userId },
        { $set: { saved: true } },
        { returnDocument: "after" }
    );

    if (!job) {
        return res.status(404).json({ message: "Job not found" });
    }

    res.json({ message: "Job saved", job });
});

const unsaveJob = guard(async (req, res) => {
    const job = await Job.findOne({ _id: req.params.id, user: req.userId });

    if (!job) {
        return res.status(404).json({ message: "Job not found" });
    }

    if ((job.source || "manual") === "manual") {
        return res.status(400).json({
            message: "Manually added jobs can't be unsaved. Delete the job instead"
        });
    }

    const hasApplication = await Application.exists({ user: req.userId, job: job._id });

    if (hasApplication) {
        return res.status(400).json({
            message: "This job has an application. Remove the application first"
        });
    }

    job.saved = false;
    await job.save();

    res.json({ message: "Job removed from saved", job });
});

// ---------- company boards ----------

const listBoards = guard(async (req, res) => {
    res.json(await CompanyBoard.find({ user: req.userId }).sort({ companyName: 1 }));
});

const addBoard = guard(async (req, res) => {
    const { provider, token } = parseBoardInput(req.body.provider, req.body.token);

    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const exists = await CompanyBoard.findOne({
        user: req.userId,
        provider,
        token: new RegExp(`^${escaped}$`, "i")
    });

    if (exists) {
        return res.status(400).json({ message: "You already follow this company" });
    }

    const companyName = String(req.body.companyName || "").trim().slice(0, 80) || prettifyToken(token);

    // Created only after a successful live fetch, so typos never get stored
    const board = new CompanyBoard({ user: req.userId, provider, token, companyName });
    const result = await sync.syncBoard(req.userId, board, { force: true });

    if (!result.ok) {
        const kind = result.kind;

        return res.status(STATUS_FOR_KIND[kind] || 502).json({
            message: kind === "not_found"
                ? `No ${provider} job board named "${token}" was found. Check the name in the company's careers URL`
                : result.error,
            kind
        });
    }

    res.status(201).json({
        message: `Following ${companyName}: ${result.fetched} open job(s) found`,
        board,
        result
    });
});

const removeBoard = guard(async (req, res) => {
    const board = await CompanyBoard.findOneAndDelete({ _id: req.params.id, user: req.userId });

    if (!board) {
        return res.status(404).json({ message: "Company not found" });
    }

    // drop jobs the user never saved; saved jobs and applications stay
    const removed = await Job.deleteMany({
        user: req.userId,
        boardKey: `${board.provider}:${board.token}`,
        saved: false
    });

    res.json({
        message: `Stopped following ${board.companyName}`,
        removedJobs: removed.deletedCount
    });
});

// ---------- refresh / sync ----------

const refreshJobs = guard(async (req, res) => {
    const boardId = req.body?.boardId;
    const boards = await sync.refreshBoards(req.userId, { boardId, force: req.body?.force === true });

    if (boardId && boards.length === 0) {
        return res.status(404).json({ message: "Company not found" });
    }

    const ok = boards.filter((b) => b.ok);
    const inserted = ok.reduce((n, b) => n + b.inserted, 0);

    res.json({
        message: boards.length
            ? `Refreshed ${ok.length}/${boards.length} compan${boards.length === 1 ? "y" : "ies"}, ${inserted} new job(s)`
            : "You are not following any companies yet",
        boards
    });
});

const syncJobs = guard(async (req, res) => {
    const result = await sync.syncAll(req.userId, { force: req.body?.force === true });

    const closed = result.boards.reduce((n, b) => n + (b.expired || 0), 0)
        + result.expired.deadlinePassed + result.expired.stale;

    res.json({
        message: `Sync complete: ${closed} job(s) marked closed, ${result.purged} old listing(s) removed`,
        ...result
    });
});

module.exports = {
    getSources, fetchJobs, discoverJobs, saveJob, unsaveJob,
    listBoards, addBoard, removeBoard, refreshJobs, syncJobs
};
