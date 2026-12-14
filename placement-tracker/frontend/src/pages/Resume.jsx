import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import Navbar from "../components/Navbar";

function Resume() {
    const [resume, setResume] = useState(null);
    const [file, setFile] = useState(null);
    const [uploading, setUploading] = useState(false);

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
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to load resume"
            );
        }
    };

    const fetchMatches = async () => {
        setLoadingMatches(true);

        try {
            const response = await api.get("/resume/matches", {
                params: { minScore }
            });

            setMatches(response.data.matches);
            // Everything is ticked by default; the user can untick
            setSelected(response.data.matches.map((m) => m.jobId));
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to find matching jobs"
            );
        } finally {
            setLoadingMatches(false);
        }
    };

    const handleUpload = async (e) => {
        e.preventDefault();

        if (!file) {
            setError("Choose a resume file first");
            return;
        }

        setError("");
        setSuccess("");
        setUploading(true);

        try {
            const formData = new FormData();
            formData.append("resume", file);

            await api.post("/resume", formData);

            setFile(null);
            e.target.reset();
            setSuccess("Resume analyzed. Review the matching jobs below.");

            // The matches effect below re-runs when the resume changes
            await fetchResume();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to upload resume"
            );
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async () => {
        try {
            await api.delete("/resume");
            setResume(null);
            setMatches([]);
            setSelected([]);
            setSuccess("");
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to delete resume"
            );
        }
    };

    const toggleSelected = (jobId) => {
        setSelected((prev) =>
            prev.includes(jobId)
                ? prev.filter((id) => id !== jobId)
                : [...prev, jobId]
        );
    };

    const handleAutoApply = async () => {
        setError("");
        setSuccess("");
        setApplying(true);

        try {
            const response = await api.post("/resume/auto-apply", {
                minScore,
                jobIds: selected
            });

            setSuccess(response.data.message);
            await fetchMatches();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Auto-apply failed"
            );
        } finally {
            setApplying(false);
        }
    };

    useEffect(() => {
        fetchResume();
    }, []);

    // Re-run matching when a resume exists or the threshold changes
    useEffect(() => {
        if (resume) {
            fetchMatches();
        }
    }, [resume?.uploadedAt, minScore]);

    return (
        <div className="page">
            <Navbar />

            <div className="page-content">
                <h1>Resume</h1>

                {error && (
                    <p className="error-message">{error}</p>
                )}

                {success && (
                    <p className="success-message">
                        {success}{" "}
                        {success.startsWith("Created") && (
                            <Link to="/applications">
                                View applications
                            </Link>
                        )}
                    </p>
                )}

                {/* Upload */}
                <div className="form-card">
                    <h2>
                        {resume ? "Replace Resume" : "Upload Resume"}
                    </h2>

                    <form className="job-form" onSubmit={handleUpload}>
                        <input
                            type="file"
                            accept=".pdf,.docx,.txt"
                            onChange={(e) =>
                                setFile(e.target.files[0] || null)
                            }
                        />

                        <button type="submit" disabled={uploading}>
                            {uploading ? "Analyzing..." : "Upload & Analyze"}
                        </button>
                    </form>

                    <p className="hint-text">
                        PDF, DOCX or TXT, up to 5 MB. Scanned image PDFs
                        can't be read.
                    </p>
                </div>

                {/* Analysis */}
                {resume && (
                    <div className="form-card">
                        <div className="resume-header">
                            <h2>{resume.fileName}</h2>

                            <div className="button-group">
                                <button
                                    className="delete-button"
                                    onClick={handleDelete}
                                >
                                    Remove
                                </button>
                            </div>
                        </div>

                        {resume.summary && (
                            <p className="resume-summary">
                                {resume.summary}
                            </p>
                        )}

                        <h3>
                            Skills found ({resume.skills.length})
                        </h3>

                        <div className="chip-list">
                            {resume.skills.length === 0 ? (
                                <p>No known skills detected.</p>
                            ) : (
                                resume.skills.map((skill) => (
                                    <span className="chip" key={skill}>
                                        {skill}
                                    </span>
                                ))
                            )}
                        </div>

                        {resume.roles.length > 0 && (
                            <>
                                <h3>Suited for</h3>

                                <div className="chip-list">
                                    {resume.roles.map((role) => (
                                        <span
                                            className="chip chip-role"
                                            key={role}
                                        >
                                            {role}
                                        </span>
                                    ))}
                                </div>
                            </>
                        )}

                        <p className="hint-text">
                            Analyzed with{" "}
                            {resume.analyzedBy === "ai"
                                ? "AI"
                                : "keyword matching"}
                        </p>
                    </div>
                )}

                {/* Matches */}
                {resume && (
                    <div className="jobs-list">
                        <h2>Matching Jobs</h2>

                        <div className="score-control">
                            <label htmlFor="minScore">
                                Minimum match: <b>{minScore}%</b>
                            </label>

                            <input
                                id="minScore"
                                type="range"
                                min="10"
                                max="100"
                                step="5"
                                value={minScore}
                                onChange={(e) =>
                                    setMinScore(Number(e.target.value))
                                }
                            />
                        </div>

                        {loadingMatches ? (
                            <p>Finding matches...</p>
                        ) : matches.length === 0 ? (
                            <p>
                                No unapplied jobs match at this level.
                                Add jobs with a description on the Jobs
                                page, or lower the minimum.
                            </p>
                        ) : (
                            <>
                                {matches.map((m) => (
                                    <div
                                        className="job-card"
                                        key={m.jobId}
                                    >
                                        <label className="match-row">
                                            <input
                                                type="checkbox"
                                                checked={selected.includes(m.jobId)}
                                                onChange={() =>
                                                    toggleSelected(m.jobId)
                                                }
                                            />

                                            <div>
                                                <h3>{m.company}</h3>
                                                <p>{m.role}</p>
                                                {m.location && (
                                                    <p>{m.location}</p>
                                                )}

                                                <div className="chip-list">
                                                    {m.matchedSkills.map((s) => (
                                                        <span
                                                            className="chip chip-match"
                                                            key={s}
                                                        >
                                                            {s}
                                                        </span>
                                                    ))}
                                                    {m.missingSkills.map((s) => (
                                                        <span
                                                            className="chip chip-missing"
                                                            key={s}
                                                        >
                                                            {s}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        </label>

                                        <span className="score-badge">
                                            {m.score}%
                                        </span>
                                    </div>
                                ))}

                                <div className="button-group">
                                    <button
                                        onClick={handleAutoApply}
                                        disabled={
                                            applying ||
                                            selected.length === 0
                                        }
                                    >
                                        {applying
                                            ? "Applying..."
                                            : `Auto-apply to ${selected.length} job(s)`}
                                    </button>
                                </div>

                                <p className="hint-text">
                                    This adds them to your Applications
                                    tracker as "Applied". It doesn't submit
                                    anything to the company, so you still
                                    apply on their site.
                                </p>
                            </>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default Resume;
