import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import Navbar from "../components/Navbar";

// Soft traffic-light colours (pastel, not harsh)
const scoreColor = (n) => (n >= 70 ? "#6aa886" : n >= 40 ? "#e6c25a" : "#ee8f77");

function ScoreRing({ score }) {
    const radius = 54;
    const circumference = 2 * Math.PI * radius;

    return (
        <div className="ring">
            <svg width="132" height="132" viewBox="0 0 132 132">
                <circle cx="66" cy="66" r={radius} fill="none" stroke="#eee8dc" strokeWidth="12" />
                <circle
                    cx="66" cy="66" r={radius} fill="none" stroke={scoreColor(score)} strokeWidth="12"
                    strokeLinecap="round" strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - score / 100)}
                />
            </svg>
            <div className="ring-num"><b>{score}%</b><small>Overall score</small></div>
        </div>
    );
}

function Resume() {
    const [resume, setResume] = useState(null);
    const [tab, setTab] = useState("analysis");
    const [uploading, setUploading] = useState(false);
    const [dragging, setDragging] = useState(false);
    const fileInput = useRef(null);

    const [minScore, setMinScore] = useState(50);
    const [matches, setMatches] = useState([]);
    const [selected, setSelected] = useState([]);
    const [loadingMatches, setLoadingMatches] = useState(false);
    const [applying, setApplying] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const fetchResume = async () => {
        try {
            const response = await api.get("/resume");

            setResume(response.data);
        } catch (err) {
            setError(err.response?.data?.message || "Failed to load resume");
        }
    };

    const fetchMatches = async () => {
        setLoadingMatches(true);

        try {
            const response = await api.get("/resume/matches", { params: { minScore } });

            setMatches(response.data.matches);
            setSelected(response.data.matches.map((m) => m.jobId));
        } catch (err) {
            setError(err.response?.data?.message || "Failed to find matching jobs");
        } finally {
            setLoadingMatches(false);
        }
    };

    const uploadFile = async (file) => {
        if (!file) return;

        setError("");
        setSuccess("");
        setUploading(true);

        try {
            const formData = new FormData();

            formData.append("resume", file);
            await api.post("/resume", formData);

            setTab("analysis");
            setSuccess("Resume analyzed. Fix the issues below and re-upload to watch your score improve.");
            await fetchResume();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to upload resume");
        } finally {
            setUploading(false);

            if (fileInput.current) fileInput.current.value = "";
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        uploadFile(e.dataTransfer.files[0]);
    };

    const handleDelete = async () => {
        try {
            await api.delete("/resume");
            setResume(null);
            setMatches([]);
            setSelected([]);
            setSuccess("");
        } catch (err) {
            setError(err.response?.data?.message || "Failed to delete resume");
        }
    };

    const toggleSelected = (jobId) =>
        setSelected((prev) => (prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId]));

    const handleAutoApply = async () => {
        setError("");
        setSuccess("");
        setApplying(true);

        try {
            const response = await api.post("/resume/auto-apply", { minScore, jobIds: selected });

            setSuccess(response.data.message);
            await fetchMatches();
        } catch (err) {
            setError(err.response?.data?.message || "Auto-apply failed");
        } finally {
            setApplying(false);
        }
    };

    useEffect(() => {
        const load = async () => {
            try {
                const response = await api.get("/resume");

                setResume(response.data);
            } catch (err) {
                setError(err.response?.data?.message || "Failed to load resume");
            }
        };

        load();
    }, []);

    useEffect(() => {
        if (resume) fetchMatches();
    }, [resume?.uploadedAt, minScore]);

    const analysis = resume?.analysis;

    const uploadZone = (
        <div
            className={`dropzone ${dragging ? "drag" : ""}`}
            role="button"
            tabIndex={0}
            aria-label="Upload resume file. PDF, DOCX or TXT up to 5 MB"
            onClick={() => fileInput.current?.click()}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileInput.current?.click();
                }
            }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
        >
            <div className="dz-icon">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                </svg>
            </div>
            <b>{uploading ? "Analyzing your resume..." : "Drop your resume here, or click to browse"}</b>
            <span>PDF, DOCX or TXT · up to 5 MB</span>
        </div>
    );

    return (
        <div className="page">
            <Navbar />

            <div className="page-content">
                <div className="page-head">
                    <h1>Resume</h1>
                    <p>Upload once. Get a quality check and jobs that fit your skills.</p>
                </div>

                <input ref={fileInput} type="file" accept=".pdf,.docx,.txt" hidden onChange={(e) => uploadFile(e.target.files[0])} />

                {error && <p className="error-message">{error}</p>}
                {success && (
                    <p className="success-message">
                        {success} {success.startsWith("Created") && <Link to="/applications">View applications</Link>}
                    </p>
                )}

                {!resume && uploadZone}

                {resume && (
                    <>
                        <div className="file-bar">
                            <div className="avatar">📄</div>
                            <div>
                                <b>{resume.fileName}</b>
                                <small>
                                    {analysis?.words} words · {resume.analyzedBy === "ai" ? "Analyzed with AI" : "Keyword analysis"}
                                </small>
                            </div>
                            <button className="btn soft" onClick={() => fileInput.current?.click()} disabled={uploading}>
                                {uploading ? "Analyzing..." : "Replace"}
                            </button>
                            <button className="btn peach" onClick={handleDelete}>Remove</button>
                        </div>

                        <div className="tabs">
                            <button className={`tab ${tab === "analysis" ? "active" : ""}`} onClick={() => setTab("analysis")}>
                                Analysis
                                {analysis?.issueCount > 0 && <span className="tab-count alert">{analysis.issueCount}</span>}
                            </button>
                            <button className={`tab ${tab === "matching" ? "active" : ""}`} onClick={() => setTab("matching")}>
                                Job matching <span className="tab-count">{matches.length}</span>
                            </button>
                        </div>

                        {/* ---------------- ANALYSIS ---------------- */}
                        {tab === "analysis" && analysis && (
                            <div className="analysis">
                                <div className="panel">
                                    <h3>Resume score</h3>

                                    <div className="score-top" style={{ marginTop: 14 }}>
                                        <ScoreRing score={analysis.score} />

                                        <div className="bars">
                                            {analysis.categories.map((c) => (
                                                <div key={c.key}>
                                                    <div className="bar-top">
                                                        <span>{c.label}</span>
                                                        <span>{c.issues.length ? `${c.issues.length} issue${c.issues.length > 1 ? "s" : ""}` : "Good"}</span>
                                                    </div>
                                                    <div className="bar"><i style={{ width: `${c.score}%`, background: scoreColor(c.score) }} /></div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <h4 className="issues-title">
                                        {analysis.issueCount ? `${analysis.issueCount} thing${analysis.issueCount > 1 ? "s" : ""} to improve` : "Nothing to fix"}
                                    </h4>

                                    {analysis.issueCount === 0 && <div className="all-good">Your resume covers all the basics. Nice work!</div>}

                                    {analysis.categories.flatMap((c) =>
                                        c.issues.map((issue) => (
                                            <details className="issue" key={`${c.key}-${issue.title}`}>
                                                <summary>
                                                    <span className="dot" style={{ background: scoreColor(c.score) }} />
                                                    {issue.title}
                                                </summary>
                                                <p>{issue.detail}</p>
                                            </details>
                                        ))
                                    )}
                                </div>

                                <div className="side-stack">
                                    <div className="panel">
                                        <h3>Skills found ({resume.skills.length})</h3>
                                        <div className="chip-list">
                                            {resume.skills.length === 0
                                                ? <p className="hint-text">No known skills detected.</p>
                                                : resume.skills.map((s) => <span className="chip" key={s}>{s}</span>)}
                                        </div>

                                        {resume.roles.length > 0 && (
                                            <>
                                                <h3 style={{ marginTop: 6 }}>Suited for</h3>
                                                <div className="chip-list">
                                                    {resume.roles.map((r) => <span className="chip chip-role" key={r}>{r}</span>)}
                                                </div>
                                            </>
                                        )}

                                        {resume.summary && <p className="hint-text">{resume.summary}</p>}
                                    </div>

                                    <div className="tip">
                                        <b>Improve, then re-upload</b>
                                        <p>
                                            The score comes from visible checks on your resume text: contact details,
                                            sections, numbers, skills and length. Edit your file and press Replace to see it change.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ---------------- MATCHING ---------------- */}
                        {tab === "matching" && (
                            <div>
                                <div className="slider">
                                    <label htmlFor="minScore">Minimum match: <b>{minScore}%</b></label>
                                    <input id="minScore" type="range" min="10" max="100" step="5" value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} />
                                </div>

                                {loadingMatches ? (
                                    <p>Finding matches...</p>
                                ) : matches.length === 0 ? (
                                    <div className="empty">
                                        No open jobs match at this level. Lower the minimum, or bring in more openings from{" "}
                                        <Link to="/find-jobs">Find Jobs</Link>.
                                    </div>
                                ) : (
                                    <>
                                        {matches.map((m) => (
                                            <label className="match-card" key={m.jobId}>
                                                <input type="checkbox" checked={selected.includes(m.jobId)} onChange={() => toggleSelected(m.jobId)} />

                                                <div className="mc-body">
                                                    <h4>{m.role}</h4>
                                                    <p>{m.company}{m.location ? ` · ${m.location}` : ""}</p>
                                                    <div className="chip-list" style={{ margin: 0 }}>
                                                        {m.matchedSkills.map((s) => <span className="chip chip-match" key={s}>{s}</span>)}
                                                        {m.missingSkills.map((s) => <span className="chip chip-missing" key={s}>{s}</span>)}
                                                    </div>
                                                </div>

                                                <span className="pct">{m.score}%</span>
                                            </label>
                                        ))}

                                        <div className="button-group" style={{ marginTop: 14 }}>
                                            <button className="btn" onClick={handleAutoApply} disabled={applying || selected.length === 0}>
                                                {applying ? "Applying..." : `Add ${selected.length} to my applications`}
                                            </button>
                                        </div>

                                        <p className="hint-text">
                                            This adds them to your Applications tracker as "Applied". It doesn't submit anything to the
                                            company, so you still apply on their site.
                                        </p>
                                    </>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

export default Resume;
