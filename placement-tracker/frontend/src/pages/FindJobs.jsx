import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";
import JobDetailsModal from "../components/JobDetailsModal";
import {
    WORKPLACE_LABELS, EMPLOYMENT_LABELS, SOURCE_LABELS,
    formatSalary, formatDate, expiredReasonText, safeUrl, errorText
} from "../utils/jobFormat";

const DEFAULT_FILTERS = {
    q: "",
    location: "",
    source: "",
    workplaceType: "",
    employmentType: "",
    postedWithin: "",
    hasSalary: false,
    minSalary: "",
    salaryCurrency: "INR",
    saved: false,
    includeClosed: false,
    sort: "newest",
    page: 1
};

const CURRENCIES = ["INR", "USD", "GBP", "EUR", "CAD", "AUD", "SGD"];

// Only send filters that are actually set
const toParams = (f) => {
    const params = { sort: f.sort, page: f.page, limit: 20 };

    ["q", "location", "source", "workplaceType", "employmentType", "postedWithin"].forEach((k) => {
        if (f[k]) params[k] = f[k];
    });

    if (f.hasSalary) params.hasSalary = true;
    if (f.saved) params.saved = true;
    if (f.includeClosed) params.status = "all";

    if (Number(f.minSalary) > 0) {
        params.minSalary = f.minSalary;
        params.salaryCurrency = f.salaryCurrency;
    }

    return params;
};

function FindJobs() {
    const [sources, setSources] = useState(null);
    const [boards, setBoards] = useState([]);
    const [results, setResults] = useState({ jobs: [], total: 0, page: 1, pages: 1 });

    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [reloadKey, setReloadKey] = useState(0);
    const [loading, setLoading] = useState(false);

    const [what, setWhat] = useState("");
    const [where, setWhere] = useState("");
    const [country, setCountry] = useState("");

    const [boardProvider, setBoardProvider] = useState("greenhouse");
    const [boardToken, setBoardToken] = useState("");
    const [boardName, setBoardName] = useState("");

    const [busy, setBusy] = useState("");
    const [selectedJob, setSelectedJob] = useState(null);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const reload = () => setReloadKey((k) => k + 1);

    const updateFilter = (patch) =>
        setFilters((f) => ({ ...f, page: 1, ...patch }));

    const loadBoards = async () => {
        try {
            const response = await api.get("/jobs/boards");
            setBoards(response.data);
        } catch (err) {
            setError(errorText(err, "Failed to load followed companies"));
        }
    };

    useEffect(() => {
        const init = async () => {
            try {
                const [sourcesResponse, boardsResponse] = await Promise.all([
                    api.get("/jobs/sources"),
                    api.get("/jobs/boards")
                ]);

                setSources(sourcesResponse.data);
                setCountry(sourcesResponse.data.aggregators[0].defaultCountry);
                setBoards(boardsResponse.data);
            } catch (err) {
                setError(errorText(err, "Failed to load job sources"));
            }
        };

        init();
    }, []);

    // Search the stored jobs whenever filters change (text inputs are debounced)
    useEffect(() => {
        let cancelled = false;

        const timer = setTimeout(async () => {
            setLoading(true);

            try {
                const response = await api.get("/jobs/discover", {
                    params: toParams(filters)
                });

                if (!cancelled) setResults(response.data);
            } catch (err) {
                if (!cancelled) setError(errorText(err, "Failed to load jobs"));
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [filters, reloadKey]);

    // Runs an action with a busy flag and shows its message
    const run = async (name, action, fallback) => {
        setError("");
        setSuccess("");
        setBusy(name);

        try {
            const message = await action();

            if (message) setSuccess(message);
        } catch (err) {
            setError(errorText(err, fallback));
        } finally {
            setBusy("");
        }
    };

    const handleLiveSearch = (e) => {
        e.preventDefault();

        run("fetch", async () => {
            const response = await api.post("/jobs/fetch", {
                what,
                where,
                country,
                resultsPerPage: 50
            });

            setFilters({ ...DEFAULT_FILTERS, source: "adzuna" });
            reload();

            return response.data.message;
        }, "Failed to fetch jobs");
    };

    const addBoard = (provider, token, companyName) =>
        run("board", async () => {
            const response = await api.post("/jobs/boards", {
                provider,
                token,
                companyName
            });

            setBoardToken("");
            setBoardName("");
            await loadBoards();
            reload();

            return response.data.message;
        }, "Failed to follow company");

    const handleAddBoard = (e) => {
        e.preventDefault();
        addBoard(boardProvider, boardToken, boardName);
    };

    const refreshBoards = (boardId) =>
        run(boardId || "refresh", async () => {
            const response = await api.post("/jobs/refresh", {
                boardId,
                force: Boolean(boardId)
            });

            await loadBoards();
            reload();

            return response.data.message;
        }, "Failed to refresh jobs");

    const syncAll = () =>
        run("sync", async () => {
            const response = await api.post("/jobs/sync", { force: true });

            await loadBoards();
            reload();

            return response.data.message;
        }, "Sync failed");

    const removeBoard = (board) =>
        run(board._id, async () => {
            const response = await api.delete(`/jobs/boards/${board._id}`);

            await loadBoards();
            reload();

            return response.data.message;
        }, "Failed to remove company");

    const toggleSave = (job) =>
        run(job._id, async () => {
            const isSaved = job.saved !== false;

            if (isSaved) {
                await api.delete(`/jobs/${job._id}/save`);
            } else {
                await api.post(`/jobs/${job._id}/save`);
            }

            if (selectedJob?._id === job._id) {
                setSelectedJob({ ...selectedJob, saved: !isSaved });
            }

            reload();
        }, "Failed to update saved job");

    const trackApplication = (job) =>
        run(job._id, async () => {
            await api.post("/applications", { job: job._id });

            if (selectedJob?._id === job._id) {
                setSelectedJob({ ...selectedJob, tracked: true, saved: true });
            }

            reload();

            return `Tracking ${job.role} at ${job.company}`;
        }, "Failed to track application");

    const openDetails = async (job) => {
        try {
            const response = await api.get(`/jobs/${job._id}`);

            setSelectedJob({
                ...response.data,
                tracked: job.tracked,
                saved: response.data.saved !== false
            });
        } catch (err) {
            setError(errorText(err, "Failed to load job details"));
        }
    };

    const followed = new Set(boards.map((b) => `${b.provider}:${b.token}`));
    const adzuna = sources?.aggregators?.[0];

    return (
        <div className="page">
            <Navbar />

            <div className="page-content">
                <h1>Find Jobs</h1>

                {error && <p className="error-message">{error}</p>}
                {success && <p className="success-message">{success}</p>}

                {/* ---------- Live search (Adzuna) ---------- */}
                <div className="form-card">
                    <h2>Search live openings</h2>

                    {adzuna && !adzuna.configured ? (
                        <p className="hint-text">
                            Live search needs free Adzuna API keys. Get them at{" "}
                            <a href="https://developer.adzuna.com" target="_blank" rel="noopener noreferrer">
                                developer.adzuna.com
                            </a>
                            , then add ADZUNA_APP_ID and ADZUNA_APP_KEY to the backend
                            .env and restart. Following company career pages below works
                            without any keys.
                        </p>
                    ) : (
                        <form className="job-form" onSubmit={handleLiveSearch}>
                            <input
                                type="text"
                                placeholder="Job title or keywords (e.g. React developer)"
                                value={what}
                                onChange={(e) => setWhat(e.target.value)}
                            />

                            <input
                                type="text"
                                placeholder="City (e.g. Pune)"
                                value={where}
                                onChange={(e) => setWhere(e.target.value)}
                            />

                            <select
                                value={country}
                                onChange={(e) => setCountry(e.target.value)}
                            >
                                {adzuna?.countries.map((c) => (
                                    <option key={c.code} value={c.code}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>

                            <button type="submit" disabled={busy === "fetch"}>
                                {busy === "fetch" ? "Searching..." : "Search jobs"}
                            </button>
                        </form>
                    )}
                </div>

                {/* ---------- Followed companies ---------- */}
                <div className="form-card">
                    <div className="resume-header">
                        <h2>Company career pages</h2>

                        <div className="button-group">
                            <button
                                className="secondary-button"
                                onClick={() => refreshBoards()}
                                disabled={!boards.length || busy === "refresh"}
                            >
                                {busy === "refresh" ? "Refreshing..." : "Refresh all"}
                            </button>

                            <button
                                className="secondary-button"
                                onClick={syncAll}
                                disabled={busy === "sync"}
                                title="Refresh, mark closed jobs and clear old listings"
                            >
                                {busy === "sync" ? "Syncing..." : "Sync & clean up"}
                            </button>
                        </div>
                    </div>

                    <p className="hint-text">
                        Follow a company to pull its real openings straight from its
                        Greenhouse, Lever or Ashby careers page. Paste a careers link
                        or just the company's board name.
                    </p>

                    <form className="job-form" onSubmit={handleAddBoard}>
                        <select
                            value={boardProvider}
                            onChange={(e) => setBoardProvider(e.target.value)}
                        >
                            <option value="greenhouse">Greenhouse</option>
                            <option value="lever">Lever</option>
                            <option value="ashby">Ashby</option>
                        </select>

                        <input
                            type="text"
                            placeholder="Board name or careers URL (e.g. stripe)"
                            value={boardToken}
                            onChange={(e) => setBoardToken(e.target.value)}
                        />

                        <input
                            type="text"
                            placeholder="Company name (optional)"
                            value={boardName}
                            onChange={(e) => setBoardName(e.target.value)}
                        />

                        <button type="submit" disabled={busy === "board" || !boardToken}>
                            {busy === "board" ? "Checking..." : "Follow company"}
                        </button>
                    </form>

                    {sources?.suggestions?.length > 0 && (
                        <div className="chip-list">
                            {sources.suggestions
                                .filter((s) => !followed.has(`${s.provider}:${s.token}`))
                                .map((s) => (
                                    <button
                                        type="button"
                                        className="chip chip-button"
                                        key={`${s.provider}:${s.token}`}
                                        disabled={busy === "board"}
                                        onClick={() => addBoard(s.provider, s.token, s.name)}
                                        title={`Follow ${s.name} on ${SOURCE_LABELS[s.provider]}`}
                                    >
                                        + {s.name}
                                    </button>
                                ))}
                        </div>
                    )}

                    {boards.length > 0 && (
                        <div className="board-list">
                            {boards.map((board) => (
                                <div className="board-row" key={board._id}>
                                    <div>
                                        <b>{board.companyName}</b>
                                        <span className="badge">{SOURCE_LABELS[board.provider]}</span>

                                        <p className="hint-text">
                                            {board.lastStatus === "error"
                                                ? `Last sync failed: ${board.lastError}`
                                                : `${board.jobCount} open job(s) · synced ${formatDate(board.lastSyncedAt, "never")}`}
                                        </p>
                                    </div>

                                    <div className="button-group">
                                        <button
                                            onClick={() => refreshBoards(board._id)}
                                            disabled={busy === board._id}
                                        >
                                            {busy === board._id ? "..." : "Refresh"}
                                        </button>

                                        <button
                                            className="delete-button"
                                            onClick={() => removeBoard(board)}
                                            disabled={busy === board._id}
                                        >
                                            Unfollow
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* ---------- Filters ---------- */}
                <div className="form-card">
                    <h2>Browse jobs</h2>

                    <div className="filters-grid">
                        <input
                            type="text"
                            placeholder="Search title, company, skill"
                            value={filters.q}
                            onChange={(e) => updateFilter({ q: e.target.value })}
                        />

                        <input
                            type="text"
                            placeholder="Location"
                            value={filters.location}
                            onChange={(e) => updateFilter({ location: e.target.value })}
                        />

                        <select
                            value={filters.source}
                            onChange={(e) => updateFilter({ source: e.target.value })}
                        >
                            <option value="">All sources</option>
                            {Object.entries(SOURCE_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>

                        <select
                            value={filters.workplaceType}
                            onChange={(e) => updateFilter({ workplaceType: e.target.value })}
                        >
                            <option value="">Any work type</option>
                            {Object.entries(WORKPLACE_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>

                        <select
                            value={filters.employmentType}
                            onChange={(e) => updateFilter({ employmentType: e.target.value })}
                        >
                            <option value="">Any employment type</option>
                            {Object.entries(EMPLOYMENT_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>

                        <select
                            value={filters.postedWithin}
                            onChange={(e) => updateFilter({ postedWithin: e.target.value })}
                        >
                            <option value="">Any time</option>
                            <option value="1">Last 24 hours</option>
                            <option value="7">Last 7 days</option>
                            <option value="30">Last 30 days</option>
                        </select>

                        <div className="inline-field">
                            <input
                                type="number"
                                min="0"
                                placeholder="Min salary / year"
                                value={filters.minSalary}
                                onChange={(e) => updateFilter({ minSalary: e.target.value })}
                            />

                            <select
                                value={filters.salaryCurrency}
                                onChange={(e) => updateFilter({ salaryCurrency: e.target.value })}
                            >
                                {CURRENCIES.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>

                        <select
                            value={filters.sort}
                            onChange={(e) => updateFilter({ sort: e.target.value })}
                        >
                            <option value="newest">Newest first</option>
                            <option value="salary">Highest salary</option>
                            <option value="company">Company A–Z</option>
                        </select>
                    </div>

                    <div className="check-row">
                        <label>
                            <input
                                type="checkbox"
                                checked={filters.hasSalary}
                                onChange={(e) => updateFilter({ hasSalary: e.target.checked })}
                            />
                            Salary disclosed
                        </label>

                        <label>
                            <input
                                type="checkbox"
                                checked={filters.saved}
                                onChange={(e) => updateFilter({ saved: e.target.checked })}
                            />
                            Saved only
                        </label>

                        <label>
                            <input
                                type="checkbox"
                                checked={filters.includeClosed}
                                onChange={(e) => updateFilter({ includeClosed: e.target.checked })}
                            />
                            Include closed jobs
                        </label>

                        <button
                            type="button"
                            className="link-like"
                            onClick={() => setFilters(DEFAULT_FILTERS)}
                        >
                            Reset filters
                        </button>
                    </div>
                </div>

                {/* ---------- Results ---------- */}
                <div className="jobs-list">
                    <h2>
                        {loading ? "Loading..." : `${results.total} job${results.total === 1 ? "" : "s"}`}
                    </h2>

                    {!loading && results.jobs.length === 0 && (
                        <p>
                            No jobs match. Search live openings or follow a company above
                            to bring in real listings.
                        </p>
                    )}

                    {results.jobs.map((job) => {
                        const source = job.source || "manual";
                        const applyUrl = safeUrl(job.applyUrl);
                        const expired = job.status === "expired";

                        return (
                            <div
                                className={`job-card job-card-rich ${expired ? "job-expired" : ""}`}
                                key={job._id}
                            >
                                <div className="job-main">
                                    <h3>{job.role}</h3>

                                    <p className="job-company">
                                        {job.company}
                                        {job.location ? ` · ${job.location}` : ""}
                                    </p>

                                    <div className="badge-row">
                                        <span className="badge badge-source">
                                            {SOURCE_LABELS[source] || source}
                                        </span>

                                        {job.workplaceType && (
                                            <span className="badge">{WORKPLACE_LABELS[job.workplaceType]}</span>
                                        )}

                                        {job.employmentType && (
                                            <span className="badge">{EMPLOYMENT_LABELS[job.employmentType]}</span>
                                        )}

                                        {expired && (
                                            <span
                                                className="badge badge-closed"
                                                title={expiredReasonText(job.expiredReason)}
                                            >
                                                Closed
                                            </span>
                                        )}

                                        {job.tracked && <span className="badge badge-tracked">Tracking</span>}
                                    </div>

                                    <p className="job-salary">
                                        💰 {formatSalary(job.salary)}
                                        <span className="job-posted">
                                            {" "}· Posted {formatDate(job.postedAt)}
                                        </span>
                                    </p>

                                    {job.skills?.length > 0 && (
                                        <div className="chip-list">
                                            {job.skills.slice(0, 6).map((s) => (
                                                <span className="chip" key={s}>{s}</span>
                                            ))}
                                            {job.skills.length > 6 && (
                                                <span className="chip chip-missing">
                                                    +{job.skills.length - 6}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {job.snippet && (
                                        <p className="job-description">
                                            {job.snippet}{job.snippet.length >= 280 ? "..." : ""}
                                        </p>
                                    )}
                                </div>

                                <div className="job-actions">
                                    <button onClick={() => openDetails(job)}>Details</button>

                                    {applyUrl && !expired && (
                                        <a
                                            className="link-button"
                                            href={applyUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            Apply ↗
                                        </a>
                                    )}

                                    {source !== "manual" && (
                                        <button
                                            className="secondary-button"
                                            onClick={() => toggleSave(job)}
                                            disabled={busy === job._id}
                                        >
                                            {job.saved ? "Saved ✓" : "Save"}
                                        </button>
                                    )}

                                    <button
                                        onClick={() => trackApplication(job)}
                                        disabled={job.tracked || busy === job._id}
                                    >
                                        {job.tracked ? "Tracked" : "Track"}
                                    </button>
                                </div>
                            </div>
                        );
                    })}

                    {results.pages > 1 && (
                        <div className="pagination">
                            <button
                                className="secondary-button"
                                disabled={results.page <= 1}
                                onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
                            >
                                ← Previous
                            </button>

                            <span>Page {results.page} of {results.pages}</span>

                            <button
                                className="secondary-button"
                                disabled={results.page >= results.pages}
                                onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
                            >
                                Next →
                            </button>
                        </div>
                    )}

                    {results.jobs.some((j) => j.source === "adzuna") && (
                        <p className="hint-text">Jobs by Adzuna</p>
                    )}
                </div>
            </div>

            <JobDetailsModal
                job={selectedJob}
                onClose={() => setSelectedJob(null)}
                onSave={toggleSave}
                onTrack={trackApplication}
            />
        </div>
    );
}

export default FindJobs;
