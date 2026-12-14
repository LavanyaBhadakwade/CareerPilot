const mongoose = require("mongoose");

const Job = require("../../models/Job");
const Application = require("../../models/Application");
const CompanyBoard = require("../../models/CompanyBoard");

const { adzuna, BOARD_PROVIDERS } = require("./providers");
const { ProviderError } = require("./errors");
const { fingerprint } = require("./normalizer");

const DAY = 24 * 60 * 60 * 1000;

const STALE_DAYS = Number(process.env.JOB_STALE_DAYS) || 30;
const PURGE_DAYS = 30;
// A board must have been synced at least this long ago to be fetched again
// (unless the user forces it), so repeated clicks don't hammer the provider.
const MIN_RESYNC_MS = 5 * 60 * 1000;

const ATS = ["greenhouse", "lever", "ashby"];

const buildSourceKey = (userId, source, externalId) =>
    `${userId}:${source}:${externalId}`;

// ---------- upsert + duplicate detection ----------

// Give jobs created before this feature (manual ones) a fingerprint so that an
// imported copy of the same job can be recognised.
const backfillFingerprints = async (userId) => {
    const missing = await Job.find({
        user: userId,
        fingerprint: { $exists: false }
    }).select("company role location").limit(2000);

    if (missing.length === 0) return;

    await Job.bulkWrite(
        missing.map((job) => ({
            updateOne: {
                filter: { _id: job._id },
                update: { $set: { fingerprint: fingerprint(job) } }
            }
        })),
        { ordered: false }
    );
};

// Stores normalized jobs for a user. Returns counts plus the stored documents.
//  - same sourceKey          -> updated in place (never duplicated)
//  - same job, other source  -> kept once (see rule below)
const upsertJobs = async (userId, jobs) => {
    const now = new Date();

    await backfillFingerprints(userId);

    // 1. one entry per sourceKey (providers sometimes repeat a posting)
    const byKey = new Map();

    for (const job of jobs) {
        byKey.set(buildSourceKey(userId, job.source, job.externalId), job);
    }

    const items = [...byKey.entries()].map(([sourceKey, job]) => ({ sourceKey, job }));

    // 2. the same job already stored under a different source?
    const fingerprints = [...new Set(items.map((i) => i.job.fingerprint))];
    const existing = fingerprints.length
        ? await Job.find({ user: userId, fingerprint: { $in: fingerprints } })
            .select("source saved fingerprint")
        : [];

    const supersede = [];
    let skippedDuplicates = 0;
    const accepted = [];

    for (const item of items) {
        const clashes = existing.filter(
            (doc) => doc.fingerprint === item.job.fingerprint && doc.source !== item.job.source
        );

        if (clashes.length === 0) {
            accepted.push(item);
            continue;
        }

        // A company's own career page beats an aggregator listing. Replace the
        // aggregator copy only if the user never saved it; otherwise keep what
        // exists and drop the incoming duplicate.
        const replaceable =
            ATS.includes(item.job.source) &&
            clashes.every((doc) => doc.source === "adzuna" && doc.saved === false);

        if (replaceable) {
            supersede.push(...clashes.map((doc) => doc._id));
            accepted.push(item);
        } else {
            skippedDuplicates += 1;
        }
    }

    if (supersede.length) {
        await Job.deleteMany({ _id: { $in: supersede }, saved: false });
    }

    // 3. upsert
    let inserted = 0;

    if (accepted.length) {
        const result = await Job.bulkWrite(
            accepted.map(({ sourceKey, job }) => ({
                updateOne: {
                    filter: { sourceKey },
                    update: {
                        $set: { ...job, sourceKey, status: "active", lastSeenAt: now },
                        $unset: { expiredAt: "", expiredReason: "" },
                        // never overwrite a user's choice to keep the job
                        $setOnInsert: { user: userId, saved: false }
                    },
                    upsert: true
                }
            })),
            { ordered: false }
        );

        inserted = result.upsertedCount || 0;
    }

    const keys = accepted.map((i) => i.sourceKey);
    const stored = keys.length
        ? await Job.find({ user: userId, sourceKey: { $in: keys } })
        : [];

    return {
        fetched: jobs.length,
        inserted,
        updated: accepted.length - inserted,
        skippedDuplicates,
        replacedDuplicates: supersede.length,
        jobs: stored
    };
};

// ---------- expiry ----------

// ATS boards return every open job, so a stored job missing from the latest
// response has been closed.
const expireMissingFromBoard = async (userId, boardKey, seenSourceKeys) =>
    (await Job.updateMany(
        {
            user: userId,
            boardKey,
            status: { $ne: "expired" },
            sourceKey: { $nin: seenSourceKeys }
        },
        { $set: { status: "expired", expiredAt: new Date(), expiredReason: "removed_from_board" } }
    )).modifiedCount;

// Rules that don't need a provider call
const applyExpiryRules = async (userId) => {
    const now = new Date();

    const deadlinePassed = await Job.updateMany(
        { user: userId, status: { $ne: "expired" }, deadline: { $lt: now } },
        { $set: { status: "expired", expiredAt: now, expiredReason: "deadline_passed" } }
    );

    // Aggregator searches are partial, so absence proves nothing. A listing that
    // hasn't shown up in any search for a while is flagged as probably closed.
    const stale = await Job.updateMany(
        {
            user: userId,
            source: "adzuna",
            status: { $ne: "expired" },
            lastSeenAt: { $lt: new Date(now.getTime() - STALE_DAYS * DAY) }
        },
        { $set: { status: "expired", expiredAt: now, expiredReason: "not_seen_recently" } }
    );

    return {
        deadlinePassed: deadlinePassed.modifiedCount,
        stale: stale.modifiedCount
    };
};

// Removes old expired listings the user never saved. Saved jobs and anything
// with an application are never deleted.
const purgeOldDiscovered = async (userId) => {
    const result = await Job.deleteMany({
        user: userId,
        saved: false,
        status: "expired",
        expiredAt: { $lt: new Date(Date.now() - PURGE_DAYS * DAY) }
    });

    return result.deletedCount;
};

// ---------- boards ----------

const fetchBoardJobs = async (board) => {
    const provider = BOARD_PROVIDERS[board.provider];
    const args = {
        token: board.token,
        companyName: board.companyName,
        region: board.region
    };

    const result = await provider.fetchBoard(args);

    // Lever returns { jobs, region }; the others return an array
    return Array.isArray(result) ? { jobs: result } : result;
};

const syncBoard = async (userId, board, { force = false } = {}) => {
    if (
        !force &&
        board.lastStatus === "ok" &&
        board.lastSyncedAt &&
        Date.now() - board.lastSyncedAt.getTime() < MIN_RESYNC_MS
    ) {
        return { board: board.token, skipped: true, reason: "synced_recently" };
    }

    const boardKey = `${board.provider}:${board.token}`;

    try {
        const { jobs, region } = await fetchBoardJobs(board);
        const upserted = await upsertJobs(userId, jobs);

        // Don't treat an empty response as "everything was closed": that is
        // far more likely a provider hiccup than a company closing all roles.
        let expired = 0;
        const activeBefore = await Job.countDocuments({
            user: userId, boardKey, status: { $ne: "expired" }
        });

        if (jobs.length > 0 || activeBefore === 0) {
            const seen = jobs.map((j) => buildSourceKey(userId, j.source, j.externalId));
            expired = await expireMissingFromBoard(userId, boardKey, seen);
        }

        board.lastSyncedAt = new Date();
        board.lastStatus = "ok";
        board.lastError = undefined;
        board.jobCount = await Job.countDocuments({
            user: userId, boardKey, status: { $ne: "expired" }
        });

        if (region) board.region = region;

        await board.save();

        return {
            board: board.token,
            provider: board.provider,
            ok: true,
            fetched: upserted.fetched,
            inserted: upserted.inserted,
            updated: upserted.updated,
            skippedDuplicates: upserted.skippedDuplicates,
            expired,
            warning: jobs.length === 0 && activeBefore > 0
                ? "Board returned no jobs; existing jobs were left untouched"
                : undefined
        };
    } catch (error) {
        if (!(error instanceof ProviderError)) {
            throw error;
        }

        // A brand-new board that failed its first fetch is not stored at all,
        // so a typo never turns into a dead "followed company".
        if (!board.isNew) {
            board.lastSyncedAt = new Date();
            board.lastStatus = "error";
            board.lastError = error.message;
            await board.save();
        }

        return {
            board: board.token,
            provider: board.provider,
            ok: false,
            error: error.message,
            kind: error.kind
        };
    }
};

// Refresh listings from the user's followed company boards (one or all)
const refreshBoards = async (userId, { boardId, force = false } = {}) => {
    const filter = { user: userId };

    if (boardId) filter._id = boardId;

    const boards = await CompanyBoard.find(filter);
    const results = [];

    // sequential on purpose: the HTTP client also throttles per provider
    for (const board of boards) {
        results.push(await syncBoard(userId, board, { force }));
    }

    return results;
};

// Full maintenance pass: refresh boards, apply expiry rules, purge old listings
const syncAll = async (userId, { force = false } = {}) => {
    const boards = await refreshBoards(userId, { force });
    const rules = await applyExpiryRules(userId);
    const purged = await purgeOldDiscovered(userId);

    return { boards, expired: rules, purged };
};

// ---------- Adzuna search ----------

const fetchFromAdzuna = async (userId, params) => {
    const { jobs, total } = await adzuna.search(params);
    const upserted = await upsertJobs(userId, jobs);

    return { ...upserted, totalAvailable: total };
};

// ---------- background scheduler ----------

let running = false;

const syncAllUsers = async () => {
    if (running) return;

    running = true;

    try {
        const userIds = await CompanyBoard.distinct("user");

        for (const userId of userIds) {
            try {
                await syncAll(userId);
            } catch (error) {
                console.log("Scheduled job sync failed:", error.message);
            }
        }
    } finally {
        running = false;
    }
};

// Opt-in: set JOB_SYNC_INTERVAL_HOURS in .env to enable
const startScheduler = () => {
    const hours = Number(process.env.JOB_SYNC_INTERVAL_HOURS);

    if (!Number.isFinite(hours) || hours <= 0) return;

    const timer = setInterval(syncAllUsers, hours * 60 * 60 * 1000);

    timer.unref();
    console.log(`Job sync scheduled every ${hours}h`);
};

module.exports = {
    buildSourceKey,
    upsertJobs,
    applyExpiryRules,
    purgeOldDiscovered,
    syncBoard,
    refreshBoards,
    syncAll,
    fetchFromAdzuna,
    startScheduler
};
