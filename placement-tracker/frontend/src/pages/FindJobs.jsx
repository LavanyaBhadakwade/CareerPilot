import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import Navbar from "../components/Navbar";
import JobDetailsModal from "../components/JobDetailsModal";
import {
    WORKPLACE_LABELS, EMPLOYMENT_LABELS, SOURCE_LABELS,
    formatSalary, formatDate, expiredReasonText, safeUrl, errorText
} from "../utils/jobFormat";

const DEFAULT_FILTERS = {
    q: "", location: "", source: "", workplaceType: "", employmentType: "",
    postedWithin: "", hasSalary: false, minSalary: "", salaryCurrency: "INR",
    includeClosed: false, sort: "newest", page: 1
};

const CURRENCIES = ["INR", "USD", "GBP", "EUR", "CAD", "AUD", "SGD"];
const AVATAR_COLORS = ["#c9e1d3", "#f7dcc9", "#f3e3a6", "#d8d3f0", "#cfe5ee", "#f2cfd6"];

const avatarColor = (name = "") =>
    AVATAR_COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_COLORS.length];

const timeAgo = (value) => {
    if (!value) return "";

    const days = Math.floor((Date.now() - new Date(value).getTime()) / 86400000);

    if (days < 1) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 31) return `${days}d ago`;

    return formatDate(value);
};

const toParams = (f, tab) => {
    const params = { sort: f.sort, page: f.page, limit: 20 };

    ["q", "location", "source", "workplaceType", "employmentType", "postedWithin"].forEach((k) => {
        if (f[k]) params[k] = f[k];
    });

    if (f.hasSalary) params.hasSalary = true;
    if (tab === "saved") params.saved = true;
    if (f.includeClosed) params.status = "all";

    if (Number(f.minSalary) > 0) {
        params.minSalary = f.minSalary;
        params.salaryCurrency = f.salaryCurrency;
    }

    return params;
};

function FindJobs() {
    const navigate = useNavigate();
    const [tab, setTab] = useState("discover");
    const [sources, setSources] = useState(null);
    const [boards, setBoards] = useState([]);
    const [results, setResults] = useState({ jobs: [], total: 0, page: 1, pages: 1 });
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [country, setCountry] = useState("in");
    const [showMore, setShowMore] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const [loading, setLoading] = useState(false);

    const [boardProvider, setBoardProvider] = useState("greenhouse");
    const [boardToken, setBoardToken] = useState("");
    const [boardName, setBoardName] = useState("");

    const [busy, setBusy] = useState("");
    const [selectedJob, setSelectedJob] = useState(null);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const reload = () => setReloadKey((k) => k + 1);
    const updateFilter = (patch) => setFilters((f) => ({ ...f, page: 1, ...patch }));
    const toggle = (key, value) => updateFilter({ [key]: filters[key] === value ? "" : value });

    const loadBoards = async () => {
        const response = await api.get("/jobs/boards");
        setBoards(response.data);
    };

    useEffect(() => {
        const init = async () => {
            try {
                const [s, b] = await Promise.all([api.get("/jobs/sources"), api.get("/jobs/boards")]);

                setSources(s.data);
                setCountry(s.data.aggregators[0].defaultCountry);
                setBoards(b.data);
            } catch (err) {
                setError(errorText(err, "Failed to load job sources"));
            }
        };

        init();
    }, []);

    // Stored jobs are filtered as you type; fresh openings are pulled by "Search"
    useEffect(() => {
        let cancelled = false;

        const timer = setTimeout(async () => {
            setLoading(true);

            try {
                const response = await api.get("/jobs/discover", { params: toParams(filters, tab) });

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
    }, [filters, tab, reloadKey]);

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

    const adzuna = sources?.aggregators?.[0];

    const handleSearch = (e) => {
        e.preventDefault();

        // No Adzuna keys: the search simply filters what is already stored
        if (!adzuna?.configured || (!filters.q.trim() && !filters.location.trim())) {
            reload();
            return;
        }

        run("fetch", async () => {
            const response = await api.post("/jobs/fetch", {
                what: filters.q, where: filters.location, country, resultsPerPage: 50
            });

            updateFilter({ sort: "newest" });
            reload();

            return response.data.message;
        }, "Failed to fetch jobs");
    };

    const addBoard = (provider, token, companyName) =>
        run("board", async () => {
            const response = await api.post("/jobs/boards", { provider, token, companyName });

            setBoardToken("");
            setBoardName("");
            await loadBoards();
            reload();

            return response.data.message;
        }, "Failed to follow company");

    const refreshBoards = (boardId) =>
        run(boardId || "refresh", async () => {
            const response = await api.post("/jobs/refresh", { boardId, force: Boolean(boardId) });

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
            if (job.saved !== false) {
                await api.delete(`/jobs/${job._id}/save`);
            } else {
                await api.post(`/jobs/${job._id}/save`);
            }

            if (selectedJob?._id === job._id) {
                setSelectedJob({ ...selectedJob, saved: job.saved === false });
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

            return `Tracking ${job.role} at ${job.company}. Find it under Applications.`;
        }, "Failed to track application");

    const openDetails = async (job) => {
        try {
            const response = await api.get(`/jobs/${job._id}`);

            setSelectedJob({ ...response.data, tracked: job.tracked, saved: response.data.saved !== false });
        } catch (err) {
            setError(errorText(err, "Failed to load job details"));
        }
    };

    const followed = new Set(boards.map((b) => `${b.provider}:${b.token.toLowerCase()}`));
    const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

    return (
        <div className="page">
            <Navbar />

            <div className="page-content">
                <div className="page-head">
                    <h1>Find Jobs</h1>
                    <p>Real openings from Adzuna and company career pages, all in one place.</p>
                </div>

                <div className="steps">
                    <div className="step"><b>1</b> Search, or follow companies</div>
                    <div className="step"><b>2</b> Save the ones you like</div>
                    <div className="step"><b>3</b> Track and apply</div>
                </div>

                <div className="tabs">
                    <button className={`tab ${tab === "discover" ? "active" : ""}`} onClick={() => { setTab("discover"); setFilters((f) => ({ ...f, page: 1 })); }}>
                        Discover
                    </button>
                    <button className={`tab ${tab === "saved" ? "active" : ""}`} onClick={() => { setTab("saved"); setFilters((f) => ({ ...f, page: 1 })); }}>
                        Saved
                    </button>
                    <button className={`tab ${tab === "companies" ? "active" : ""}`} onClick={() => setTab("companies")}>
                        Companies <span className="tab-count">{boards.length}</span>
                    </button>
                </div>

                {error && <p className="error-message">{error}</p>}
                {success && <p className="success-message">{success}</p>}

                {/* ================= COMPANIES ================= */}
                {tab === "companies" && (
                    <>
                        <div className="panel">
                            <h3>Follow a company</h3>
                            <p className="hint-text">
                                Their open roles are pulled straight from their official careers page and
                                show up under Discover. Paste a careers link or the company's board name.
                            </p>

                            <form
                                className="follow-row"
                                onSubmit={(e) => { e.preventDefault(); addBoard(boardProvider, boardToken, boardName); }}
                            >
                                <select value={boardProvider} onChange={(e) => setBoardProvider(e.target.value)}>
                                    <option value="greenhouse">Greenhouse</option>
                                    <option value="lever">Lever</option>
                                    <option value="ashby">Ashby</option>
                                </select>
                                <input placeholder="Board name or careers URL (e.g. stripe)" value={boardToken} onChange={(e) => setBoardToken(e.target.value)} />
                                <input placeholder="Company name (optional)" value={boardName} onChange={(e) => setBoardName(e.target.value)} />
                                <button className="btn" type="submit" disabled={busy === "board" || !boardToken}>
                                    {busy === "board" ? "Checking..." : "Follow"}
                                </button>
                            </form>

                            <div className="co-grid">
                                {sources?.suggestions
                                    ?.filter((s) => !followed.has(`${s.provider}:${s.token}`))
                                    .map((s) => (
                                        <div className="co-card" key={`${s.provider}:${s.token}`}>
                                            <div className="avatar" style={{ background: avatarColor(s.name) }}>{s.name[0]}</div>
                                            <div><b>{s.name}</b><small>{SOURCE_LABELS[s.provider]}</small></div>
                                            <button className="btn soft" disabled={busy === "board"} onClick={() => addBoard(s.provider, s.token, s.name)}>
                                                Follow
                                            </button>
                                        </div>
                                    ))}
                            </div>
                        </div>

                        <div className="panel">
                            <div className="result-head">
                                <h3>Companies you follow</h3>
                                <div className="jc-actions">
                                    <button className="btn soft" onClick={() => refreshBoards()} disabled={!boards.length || busy === "refresh"}>
                                        {busy === "refresh" ? "Refreshing..." : "Refresh all"}
                                    </button>
                                    <button className="btn ghost" onClick={syncAll} disabled={busy === "sync"} title="Refresh, mark closed jobs and clear old listings">
                                        {busy === "sync" ? "Syncing..." : "Sync & clean up"}
                                    </button>
                                </div>
                            </div>

                            {boards.length === 0 && <div className="empty">You are not following any company yet. Pick one above.</div>}

                            {boards.map((board) => (
                                <div className="board-row2" key={board._id}>
                                    <div className="avatar" style={{ background: avatarColor(board.companyName), width: 40, height: 40, fontSize: 17 }}>
                                        {board.companyName[0]}
                                    </div>
                                    <div>
                                        <b>{board.companyName}</b> <span className="badge">{SOURCE_LABELS[board.provider]}</span>
                                        <small className={board.lastStatus === "error" ? "err" : ""}>
                                            {board.lastStatus === "error"
                                                ? `Last sync failed: ${board.lastError}`
                                                : `${board.jobCount} open job(s) · synced ${formatDate(board.lastSyncedAt, "never")}`}
                                        </small>
                                    </div>
                                    <button className="btn soft" onClick={() => refreshBoards(board._id)} disabled={busy === board._id}>Refresh</button>
                                    <button className="btn peach" onClick={() => removeBoard(board)} disabled={busy === board._id}>Unfollow</button>
                                </div>
                            ))}
                        </div>
                    </>
                )}

                {/* ================= DISCOVER / SAVED ================= */}
                {tab !== "companies" && (
                    <>
                        <div className="hero">
                            <h2>{tab === "saved" ? "Your saved jobs" : "What are you looking for?"}</h2>
                            <p>
                                {tab === "saved"
                                    ? "Jobs you saved or are tracking. Filter them below."
                                    : adzuna?.configured
                                        ? "Results filter as you type. Press Search to also pull fresh openings from Adzuna."
                                        : "Results filter as you type. Add Adzuna keys to the backend .env to pull live openings, or follow companies."}
                            </p>

                            <form className="search-bar" onSubmit={handleSearch}>
                                <input placeholder="Job title, company or skill" value={filters.q} onChange={(e) => updateFilter({ q: e.target.value })} />
                                <input placeholder="City or location" value={filters.location} onChange={(e) => updateFilter({ location: e.target.value })} />
                                {adzuna?.configured && tab === "discover" && (
                                    <select value={country} onChange={(e) => setCountry(e.target.value)} title="Country for live search">
                                        {adzuna.countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                                    </select>
                                )}
                                <button type="submit" disabled={busy === "fetch"}>{busy === "fetch" ? "Searching..." : "Search"}</button>
                            </form>

                            <div className="pills">
                                <button type="button" aria-pressed={filters.workplaceType === "remote"} className={`pill ${filters.workplaceType === "remote" ? "on" : ""}`} onClick={() => toggle("workplaceType", "remote")}>Remote</button>
                                <button type="button" aria-pressed={filters.workplaceType === "hybrid"} className={`pill ${filters.workplaceType === "hybrid" ? "on" : ""}`} onClick={() => toggle("workplaceType", "hybrid")}>Hybrid</button>
                                <button type="button" aria-pressed={filters.employmentType === "internship"} className={`pill ${filters.employmentType === "internship" ? "on" : ""}`} onClick={() => toggle("employmentType", "internship")}>Internship</button>
                                <button type="button" aria-pressed={filters.employmentType === "full_time"} className={`pill ${filters.employmentType === "full_time" ? "on" : ""}`} onClick={() => toggle("employmentType", "full_time")}>Full-time</button>
                                <button type="button" aria-pressed={filters.hasSalary} className={`pill ${filters.hasSalary ? "on" : ""}`} onClick={() => updateFilter({ hasSalary: !filters.hasSalary })}>Salary shown</button>
                                <button type="button" aria-pressed={filters.postedWithin === "7"} className={`pill ${filters.postedWithin === "7" ? "on" : ""}`} onClick={() => toggle("postedWithin", "7")}>Last 7 days</button>
                                <button type="button" aria-expanded={showMore} className="pill more" onClick={() => setShowMore((v) => !v)}>{showMore ? "Fewer filters" : "More filters"}</button>
                                <button type="button" className="pill" onClick={() => setFilters(DEFAULT_FILTERS)}>Clear all</button>
                            </div>

                            {showMore && (
                                <div className="more-panel">
                                    <select value={filters.source} onChange={(e) => updateFilter({ source: e.target.value })}>
                                        <option value="">All sources</option>
                                        {Object.entries(SOURCE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                    </select>
                                    <select value={filters.employmentType} onChange={(e) => updateFilter({ employmentType: e.target.value })}>
                                        <option value="">Any employment type</option>
                                        {Object.entries(EMPLOYMENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                    </select>
                                    <div className="inline-field">
                                        <input type="number" min="0" placeholder="Min salary" value={filters.minSalary} onChange={(e) => updateFilter({ minSalary: e.target.value })} />
                                        <select value={filters.salaryCurrency} onChange={(e) => updateFilter({ salaryCurrency: e.target.value })}>
                                            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
                                        </select>
                                    </div>
                                    <select value={filters.sort} onChange={(e) => updateFilter({ sort: e.target.value })}>
                                        <option value="newest">Newest first</option>
                                        <option value="salary">Highest salary</option>
                                        <option value="company">Company A–Z</option>
                                    </select>
                                    <label>
                                        <input type="checkbox" checked={filters.includeClosed} onChange={(e) => updateFilter({ includeClosed: e.target.checked })} />
                                        Include closed jobs
                                    </label>
                                </div>
                            )}
                        </div>

                        <div className="result-head">
                            <h3>{loading ? "Loading..." : `${results.total} job${results.total === 1 ? "" : "s"}`}</h3>
                        </div>

                        {!loading && results.jobs.length === 0 && (
                            <div className="empty">
                                {tab === "saved"
                                    ? "Nothing saved yet. Save jobs from Discover with the ♡ button."
                                    : "No jobs match yet. Press Search to pull live openings, or follow companies in the Companies tab."}
                            </div>
                        )}

                        {results.jobs.map((job) => {
                            const source = job.source || "manual";
                            const applyUrl = safeUrl(job.applyUrl);
                            const expired = job.status === "expired";
                            const hasSalary = formatSalary(job.salary) !== "Not disclosed";

                            return (
                                <div className={`jc ${expired ? "closed" : ""}`} key={job._id} onClick={() => openDetails(job)}>
                                    <div className="avatar" style={{ background: avatarColor(job.company) }}>{job.company[0]}</div>

                                    <div className="jc-body">
                                        <h3 className="jc-title">{job.role}</h3>
                                        <p className="jc-sub">{job.company}{job.location ? ` · ${job.location}` : ""}</p>

                                        <div className="jc-meta">
                                            {job.workplaceType && <span className="badge">{WORKPLACE_LABELS[job.workplaceType]}</span>}
                                            {job.employmentType && <span className="badge">{EMPLOYMENT_LABELS[job.employmentType]}</span>}
                                            <span className="badge badge-source">{SOURCE_LABELS[source] || source}</span>
                                            {expired && <span className="badge badge-closed" title={expiredReasonText(job.expiredReason)}>Closed</span>}
                                            {job.tracked && <span className="badge badge-tracked">Tracking</span>}
                                        </div>

                                        <p className={`jc-salary ${hasSalary ? "" : "none"}`}>
                                            {hasSalary ? `💰 ${formatSalary(job.salary)}` : "Salary not disclosed"}
                                        </p>

                                        {job.skills?.length > 0 && (
                                            <div className="chip-list" style={{ margin: 0 }}>
                                                {job.skills.slice(0, 5).map((s) => <span className="chip" key={s}>{s}</span>)}
                                                {job.skills.length > 5 && <span className="chip chip-missing">+{job.skills.length - 5}</span>}
                                            </div>
                                        )}
                                    </div>

                                    <div className="jc-side">
                                        <span className="ago">{timeAgo(job.postedAt)}</span>

                                        <div className="jc-actions">
                                            {source !== "manual" && (
                                                <button className={`icon-btn ${job.saved ? "on" : ""}`} title={job.saved ? "Saved" : "Save job"}
                                                    disabled={busy === job._id} onClick={stop(() => toggleSave(job))}>
                                                    {job.saved ? "♥" : "♡"}
                                                </button>
                                            )}
                                            <button className="btn soft" disabled={job.tracked || busy === job._id} onClick={stop(() => trackApplication(job))}>
                                                {job.tracked ? "Tracked" : "Track"}
                                            </button>
                                        </div>

                                        <button className="btn ghost" onClick={stop(() => navigate(`/practice?job=${job._id}`))}>
                                            🎯 Prepare
                                        </button>

                                        {applyUrl && !expired && (
                                            <a className="btn" href={applyUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                                                Apply ↗
                                            </a>
                                        )}
                                    </div>
                                </div>
                            );
                        })}

                        {results.pages > 1 && (
                            <div className="pagination">
                                <button className="secondary-button" disabled={results.page <= 1} onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}>← Previous</button>
                                <span>Page {results.page} of {results.pages}</span>
                                <button className="secondary-button" disabled={results.page >= results.pages} onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}>Next →</button>
                            </div>
                        )}

                        {results.jobs.some((j) => j.source === "adzuna") && <p className="hint-text">Jobs by Adzuna</p>}
                    </>
                )}
            </div>

            <JobDetailsModal job={selectedJob} onClose={() => setSelectedJob(null)} onSave={toggleSave} onTrack={trackApplication} />
        </div>
    );
}

export default FindJobs;
