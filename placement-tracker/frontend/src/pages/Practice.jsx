import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../services/api";
import Navbar from "../components/Navbar";
import { formatDate } from "../utils/jobFormat";
import "./Practice.css";

const ROUNDS = [
    { id: "technical", icon: "💻", title: "Technical", desc: "Concepts from your skills, your resume project and what the job requires." },
    { id: "behavioral", icon: "🤝", title: "Behavioral", desc: "STAR-style questions about teamwork, challenges and learning." },
    { id: "hr", icon: "💬", title: "HR", desc: "Tell me about yourself, why this company, strengths and goals." },
    { id: "mixed", icon: "🎯", title: "Mixed", desc: "A realistic blend of technical, behavioral and HR questions." }
];
const ROUND_LABEL = Object.fromEntries(ROUNDS.map((r) => [r.id, r.title]));
const LEVELS = [["auto", "Auto"], ["fresher", "Fresher"], ["junior", "Junior"], ["mid", "Mid"], ["senior", "Senior"]];
const LEVEL_LABEL = { fresher: "Fresher (0-1 yrs)", junior: "Junior (1-3 yrs)", mid: "Mid-level (3-6 yrs)", senior: "Senior (6+ yrs)" };
const TYPE_LABEL = { technical: "Technical", project: "Your project", gap: "Skill gap", behavioral: "Behavioral", hr: "HR" };

const scoreColor = (n) => (n >= 70 ? "#6aa886" : n >= 40 ? "#e6c25a" : "#ee8f77");
const words = (s) => (s.match(/\S+/g) || []).length;
const errText = (e, f) => e.response?.data?.message || f;

// same rule as the server, only used to show what "Auto" will pick
const detectLevel = (job) => {
    const y = job?.experience?.minYears;

    if (typeof y === "number") return y < 1 ? "fresher" : y < 3 ? "junior" : y < 6 ? "mid" : "senior";

    return /\b(senior|lead|principal|staff|architect)\b/i.test(job?.role || "") ? "senior" : "fresher";
};

function Ring({ score }) {
    const r = 54, c = 2 * Math.PI * r;

    return (
        <div className="ring">
            <svg width="132" height="132" viewBox="0 0 132 132">
                <circle cx="66" cy="66" r={r} fill="none" stroke="#eee8dc" strokeWidth="12" />
                <circle cx="66" cy="66" r={r} fill="none" stroke={scoreColor(score)} strokeWidth="12" strokeLinecap="round"
                    strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
            </svg>
            <div className="ring-num"><b>{score}%</b><small>Score</small></div>
        </div>
    );
}

function Practice() {
    const [params, setParams] = useSearchParams();
    const jobId = params.get("job");
    const sessionId = params.get("session");

    const [tab, setTab] = useState("practice");
    const [job, setJob] = useState(null);
    const [jobs, setJobs] = useState([]);
    const [resume, setResume] = useState(undefined);

    const [round, setRound] = useState("technical");
    const [level, setLevel] = useState("auto");
    const [count, setCount] = useState(6);

    const [session, setSession] = useState(null);
    const [previous, setPrevious] = useState(null);
    const [qIndex, setQIndex] = useState(0);
    const [answer, setAnswer] = useState("");
    const [showHint, setShowHint] = useState(false);
    const [busy, setBusy] = useState("");
    const [progress, setProgress] = useState(null);
    const [startAi, setStartAi] = useState(null);
    const [error, setError] = useState("");
    const loadedId = useRef(null);
    const running = useRef(false);

    const openSession = (data, prev = null) => {
        const s = data;
        const firstOpen = s.questions.findIndex((q) => !q.feedback && !q.skipped);

        loadedId.current = s._id;
        setSession(s);
        setPrevious(prev);
        setQIndex(firstOpen === -1 ? 0 : firstOpen);
        setAnswer("");
        setShowHint(false);
    };

    useEffect(() => {
        const load = async () => {
            try {
                const response = await api.get("/resume");

                setResume(response.data || null);
            } catch {
                setResume(null);
            }
        };

        load();
    }, []);

    useEffect(() => {
        const load = async () => {
            try {
                if (jobId) {
                    const response = await api.get(`/jobs/${jobId}`);

                    setJob(response.data);
                } else {
                    setJob(null);
                    const response = await api.get("/jobs");

                    setJobs(response.data);
                }
            } catch (e) {
                setError(errText(e, "Failed to load job"));
            }
        };

        load();
    }, [jobId]);

    useEffect(() => {
        if (!sessionId) {
            loadedId.current = null;
            setSession(null);

            return;
        }

        if (loadedId.current === sessionId) return;

        const load = async () => {
            try {
                const response = await api.get(`/practice/${sessionId}`);

                openSession(response.data.session, response.data.previous);
            } catch (e) {
                setError(errText(e, "Failed to load session"));
            }
        };

        load();
    }, [sessionId]);

    useEffect(() => {
        if (tab !== "progress") return;

        const load = async () => {
            try {
                const response = await api.get("/practice/progress");

                setProgress(response.data);
            } catch (e) {
                setError(errText(e, "Failed to load progress"));
            }
        };

        load();
    }, [tab]);

    const run = async (name, fn, fallback) => {
        if (running.current) return;   // ignore a second click while a request is running

        running.current = true;
        setError("");
        setBusy(name);

        try {
            await fn();
        } catch (e) {
            setError(errText(e, fallback));
        } finally {
            running.current = false;
            setBusy("");
        }
    };

    const start = () =>
        run("start", async () => {
            const body = { jobId, round, count };

            if (level !== "auto") body.level = level;

            const response = await api.post("/practice/start", body);

            openSession(response.data.session);
            setStartAi(response.data.ai || null);
            setParams({ job: jobId, session: response.data.session._id });
        }, "Failed to start practice");

    const patchQuestion = (index, patch) =>
        setSession((s) => ({ ...s, questions: s.questions.map((q, i) => (i === index ? { ...q, ...patch } : q)) }));

    const finish = () =>
        run("finish", async () => {
            const response = await api.post(`/practice/${session._id}/finish`);

            setSession(response.data.session);
            setPrevious(response.data.previous);
        }, "Failed to finish session");

    const goNext = () => {
        if (qIndex < session.questions.length - 1) {
            setQIndex(qIndex + 1);
            setAnswer("");
            setShowHint(false);
        } else {
            finish();
        }
    };

    const submit = () =>
        run("answer", async () => {
            const response = await api.post(`/practice/${session._id}/answer`, { index: qIndex, answer });

            patchQuestion(qIndex, { answer, feedback: response.data.feedback, ai: response.data.ai });
        }, "Failed to submit answer");

    const skip = () =>
        run("skip", async () => {
            await api.post(`/practice/${session._id}/skip`, { index: qIndex });
            patchQuestion(qIndex, { skipped: true });
            goNext();
        }, "Failed to skip");

    const again = () => {
        loadedId.current = null;
        setSession(null);
        setParams({ job: session.job });
    };

    const review = (s) => {
        setTab("practice");
        setParams({ job: s.jobId, session: s._id });
    };

    const removeSession = (id) =>
        run(id, async () => {
            await api.delete(`/practice/${id}`);
            const response = await api.get("/practice/progress");

            setProgress(response.data);
        }, "Failed to delete");

    const stage = !session ? "setup" : session.status === "completed" ? "summary" : "session";
    const q = session?.questions[qIndex];
    const detected = detectLevel(job);

    return (
        <div className="page">
            <Navbar />

            <div className="page-content">
                <div className="page-head">
                    <h1>Interview Practice</h1>
                    <p>Answer real questions built from your resume and the job, then get feedback you can act on.</p>
                </div>

                <div className="tabs">
                    <button className={`tab ${tab === "practice" ? "active" : ""}`} onClick={() => setTab("practice")}>Practice</button>
                    <button className={`tab ${tab === "progress" ? "active" : ""}`} onClick={() => setTab("progress")}>My progress</button>
                </div>

                {error && <p className="error-message">{error}</p>}

                {/* ================= PRACTICE ================= */}
                {tab === "practice" && stage === "setup" && !jobId && (
                    <div className="panel">
                        <h3>Which job are you preparing for?</h3>
                        <p className="hint-text">Pick one of your jobs, or press "Prepare" on any listing in <Link to="/find-jobs">Find Jobs</Link>.</p>

                        {jobs.length === 0 && <div className="empty">No jobs yet. Find one in Find Jobs first.</div>}

                        {jobs.map((j) => (
                            <div className="hist-row" key={j._id}>
                                <div><b>{j.role}</b><small>{j.company}{j.location ? ` · ${j.location}` : ""}</small></div>
                                <button className="btn" onClick={() => setParams({ job: j._id })}>Practice</button>
                            </div>
                        ))}
                    </div>
                )}

                {tab === "practice" && stage === "setup" && jobId && job && (
                    <>
                        <div className="job-banner">
                            <div className="avatar">{job.company?.[0]}</div>
                            <div>
                                <b>{job.role}</b>
                                <small>{job.company}{job.location ? ` · ${job.location}` : ""}</small>
                                {job.skills?.length > 0 && (
                                    <div className="chip-list" style={{ margin: "8px 0 0" }}>
                                        {job.skills.slice(0, 6).map((s) => <span className="chip" key={s}>{s}</span>)}
                                    </div>
                                )}
                            </div>
                            <button className="btn ghost" onClick={() => setParams({})}>Change job</button>
                        </div>

                        {resume === null && (
                            <p className="notice">
                                No resume uploaded yet. <Link to="/resume">Upload it</Link> and the questions will use your own projects and skills.
                            </p>
                        )}

                        <div className="panel">
                            <h3>1. Choose the interview round</h3>
                            <div className="round-grid">
                                {ROUNDS.map((r) => (
                                    <button key={r.id} className={`round-card ${round === r.id ? "on" : ""}`} onClick={() => setRound(r.id)}>
                                        <div className="r-ico">{r.icon}</div>
                                        <b>{r.title}</b>
                                        <span>{r.desc}</span>
                                    </button>
                                ))}
                            </div>

                            <h3>2. Fine-tune</h3>
                            <div className="opt-row">
                                <div>
                                    <label>Experience level</label>
                                    <div className="tabs">
                                        {LEVELS.map(([v, l]) => (
                                            <button key={v} className={`tab ${level === v ? "active" : ""}`} onClick={() => setLevel(v)}>
                                                {v === "auto" ? `Auto (${detected})` : l}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label>Questions</label>
                                    <div className="tabs">
                                        {[4, 6, 8, 10].map((n) => (
                                            <button key={n} className={`tab ${count === n ? "active" : ""}`} onClick={() => setCount(n)}>{n}</button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <button className="btn" style={{ padding: "13px 28px", fontSize: 16 }} onClick={start} disabled={busy === "start"}>
                                {busy === "start" ? "Preparing your questions..." : "Start practice ▸"}
                            </button>
                        </div>
                    </>
                )}

                {tab === "practice" && stage === "session" && q && (
                    <>
                        <div className="q-progress">
                            <span>Question {qIndex + 1} of {session.questions.length}</span>
                            <div className="bar"><i style={{ width: `${(qIndex / session.questions.length) * 100}%`, background: "#6aa886" }} /></div>
                            <span>{ROUND_LABEL[session.round]} · {LEVEL_LABEL[session.level]}</span>
                        </div>

                        <div className="q-card">
                            <div className="q-meta">
                                <span className="badge badge-source">{TYPE_LABEL[q.type] || q.type}</span>
                                {q.topic && q.topic !== TYPE_LABEL[q.type] && <span className="badge">{q.topic}</span>}
                                <span
                                    className={`badge ${session.generatedBy === "ai" ? "badge-tracked" : "badge-closed"}`}
                                    title={startAi?.fellBack ? "AI was busy, so rule-based questions were used" : undefined}
                                >
                                    {session.generatedBy === "ai"
                                        ? `✨ AI questions${startAi?.model ? ` · ${startAi.model}` : ""}`
                                        : startAi?.fellBack ? "Rule-based questions (AI busy)" : "Rule-based questions"}
                                </span>
                            </div>

                            <h2>{q.text}</h2>

                            {q.tip && (
                                <>
                                    <button className="hint-btn" onClick={() => setShowHint((v) => !v)}>
                                        {showHint ? "Hide hint" : "💡 Need a hint?"}
                                    </button>
                                    {showHint && <p className="hint-box">{q.tip}</p>}
                                </>
                            )}

                            {!q.feedback ? (
                                <>
                                    <textarea
                                        className="answer-box"
                                        placeholder="Type your answer as you would say it in the interview..."
                                        value={answer}
                                        onChange={(e) => setAnswer(e.target.value)}
                                        maxLength={4000}
                                    />

                                    <div className="answer-foot">
                                        <small>{words(answer)} words</small>
                                        <div className="jc-actions">
                                            <button className="btn ghost" onClick={skip} disabled={busy !== ""}>Skip</button>
                                            <button className="btn" onClick={submit} disabled={busy !== "" || words(answer) === 0}>
                                                {busy === "answer" ? "Reviewing..." : "Submit answer"}
                                            </button>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <p className="your-answer">{q.answer}</p>
                            )}
                        </div>

                        {q.feedback && (
                            <>
                                <div className="fb">
                                    <Ring score={q.feedback.score} />
                                    <div>
                                        <h3>Feedback</h3>
                                        <p>{q.feedback.summary}</p>
                                    </div>
                                </div>

                                <div className="fb-cols">
                                    {q.feedback.strengths?.length > 0 && (
                                        <div className="fb-col good"><h4>✅ What worked</h4><ul>{q.feedback.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>
                                    )}
                                    {q.feedback.improvements?.length > 0 && (
                                        <div className="fb-col better"><h4>🔧 To improve</h4><ul>{q.feedback.improvements.map((s) => <li key={s}>{s}</li>)}</ul></div>
                                    )}
                                    {q.feedback.idealPoints?.length > 0 && (
                                        <div className="fb-col points"><h4>🎯 Strong answers mention</h4><ul>{q.feedback.idealPoints.map((s) => <li key={s}>{s}</li>)}</ul></div>
                                    )}
                                </div>

                                <p className="method">
                                    {q.feedback.method === "ai" ? (
                                        <>
                                            <span className="badge badge-tracked">✨ AI evaluation{q.ai?.model ? ` · ${q.ai.model}` : ""}</span>{" "}
                                            Feedback written by AI.
                                        </>
                                    ) : (
                                        <>
                                            <span className="badge badge-closed">Rule-based fallback</span>{" "}
                                            {q.ai?.fellBack
                                                ? "The AI was busy or too slow, so this was scored by the built-in checker. "
                                                : q.ai?.configured
                                                    ? "Very short answers are scored by the built-in checker. "
                                                    : ""}
                                            It measures coverage, detail and structure but can't fully judge correctness.
                                            {!q.ai?.configured && " Add an AI API key (for example a free Gemini key) on the backend for deeper AI feedback."}
                                        </>
                                    )}
                                </p>

                                <div className="button-group" style={{ marginTop: 16 }}>
                                    <button className="btn" onClick={goNext} disabled={busy !== ""}>
                                        {qIndex < session.questions.length - 1 ? "Next question ▸" : busy === "finish" ? "Finishing..." : "Finish & see results"}
                                    </button>
                                </div>
                            </>
                        )}
                    </>
                )}

                {tab === "practice" && stage === "summary" && (
                    <>
                        <div className="panel">
                            <div className="result-top">
                                <Ring score={session.overallScore} />
                                <div>
                                    <h3>{session.jobTitle} at {session.company}</h3>
                                    <p className="hint-text">{ROUND_LABEL[session.round]} round · {LEVEL_LABEL[session.level]} · {session.generatedBy === "ai" ? "AI questions" : "Smart question bank"}</p>

                                    {previous ? (
                                        <span className={`delta ${session.overallScore > previous.overallScore ? "up" : session.overallScore < previous.overallScore ? "down" : "same"}`}>
                                            {session.overallScore > previous.overallScore ? "▲ " : session.overallScore < previous.overallScore ? "▼ " : "= "}
                                            {Math.abs(session.overallScore - previous.overallScore)} points vs your last {ROUND_LABEL[session.round]} attempt ({previous.overallScore}%)
                                        </span>
                                    ) : (
                                        <span className="delta same">First attempt for this round. Practice again to see your improvement.</span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="fb-cols">
                            {session.summary?.strengths?.length > 0 && (
                                <div className="fb-col good"><h4>✅ Your strengths</h4><ul>{session.summary.strengths.map((s) => <li key={s}>{s}</li>)}</ul></div>
                            )}
                            {session.summary?.improvements?.length > 0 && (
                                <div className="fb-col better"><h4>🔧 Focus on next</h4><ul>{session.summary.improvements.map((s) => <li key={s}>{s}</li>)}</ul></div>
                            )}
                        </div>

                        {session.summary?.byTopic?.length > 1 && (
                            <div className="panel" style={{ marginTop: 16 }}>
                                <h3>By topic</h3>
                                {session.summary.byTopic.map((t) => (
                                    <div className="topic-row" key={t.topic}>
                                        <span>{t.topic}</span>
                                        <div className="bar"><i style={{ width: `${t.score}%`, background: scoreColor(t.score) }} /></div>
                                        <span>{t.score}%</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        <h3 style={{ margin: "20px 0 10px" }}>Question review</h3>
                        {session.questions.map((item, i) => (
                            <details className="review" key={i}>
                                <summary>
                                    <span className="q">{i + 1}. {item.text}</span>
                                    {item.feedback ? <span className="pct">{item.feedback.score}%</span> : <span className="badge">Skipped</span>}
                                </summary>

                                {item.feedback && (
                                    <div className="rv-body">
                                        <p className="your-answer">{item.answer}</p>
                                        <p style={{ margin: "10px 0 4px" }}><b>{item.feedback.summary}</b></p>
                                        <ul style={{ fontSize: 14 }}>
                                            {item.feedback.improvements?.map((s) => <li key={s}>{s}</li>)}
                                        </ul>
                                    </div>
                                )}
                            </details>
                        ))}

                        <div className="button-group" style={{ marginTop: 18 }}>
                            <button className="btn" onClick={again}>Practice again</button>
                            <button className="btn soft" onClick={() => setTab("progress")}>View my progress</button>
                        </div>
                    </>
                )}

                {/* ================= PROGRESS ================= */}
                {tab === "progress" && !progress && <p>Loading...</p>}

                {tab === "progress" && progress && progress.stats.attempts === 0 && (
                    <div className="empty">No completed practice yet. Finish a session and your progress shows up here.</div>
                )}

                {tab === "progress" && progress && progress.stats.attempts > 0 && (
                    <>
                        <div className="stat-row">
                            <div className="stat-box"><small>Attempts</small><b>{progress.stats.attempts}</b></div>
                            <div className="stat-box"><small>Average score</small><b>{progress.stats.average}%</b></div>
                            <div className="stat-box"><small>Best score</small><b>{progress.stats.best}%</b></div>
                            <div className="stat-box">
                                <small>Improvement</small>
                                <b style={{ color: progress.stats.improvement > 0 ? "#3f7f5e" : progress.stats.improvement < 0 ? "#a4592f" : undefined }}>
                                    {progress.stats.improvement === null ? "—" : `${progress.stats.improvement > 0 ? "+" : ""}${progress.stats.improvement}`}
                                </b>
                            </div>
                        </div>

                        <div className="panel">
                            <h3>Recent attempts</h3>
                            <div className="chart">
                                {[...progress.sessions].slice(0, 10).reverse().map((s) => (
                                    <div className="chart-col" key={s._id} title={`${s.jobTitle} · ${ROUND_LABEL[s.round]}`}>
                                        <b>{s.overallScore}</b>
                                        <i style={{ height: `${s.overallScore}%`, background: scoreColor(s.overallScore) }} />
                                        <small>{formatDate(s.completedAt).replace(/,? \d{4}$/, "")}</small>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {progress.stats.weakTopics.length > 0 && (
                            <div className="panel">
                                <h3>Topics to work on</h3>
                                {progress.stats.weakTopics.map((t) => (
                                    <div className="topic-row" key={t.topic}>
                                        <span>{t.topic}</span>
                                        <div className="bar"><i style={{ width: `${t.average}%`, background: scoreColor(t.average) }} /></div>
                                        <span>{t.average}%</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="panel">
                            <h3>History</h3>
                            {progress.sessions.map((s) => (
                                <div className="hist-row" key={s._id}>
                                    <div>
                                        <b>{s.jobTitle}</b> <span className="badge">{ROUND_LABEL[s.round]}</span>
                                        <small>{s.company} · {formatDate(s.completedAt)} · {s.answeredCount}/{s.questionCount} answered</small>
                                    </div>
                                    <span className="pct" style={{ padding: "6px 12px", borderRadius: 10, background: "var(--g-100)", color: "var(--g-700)", fontWeight: 700 }}>{s.overallScore}%</span>
                                    <button className="btn soft" onClick={() => review(s)}>Review</button>
                                    <button className="btn peach" onClick={() => removeSession(s._id)} disabled={busy === s._id}>Delete</button>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

export default Practice;
