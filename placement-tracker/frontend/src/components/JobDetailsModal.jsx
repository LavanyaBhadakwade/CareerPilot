import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
    WORKPLACE_LABELS, EMPLOYMENT_LABELS, SOURCE_LABELS,
    formatSalary, formatDate, formatExperience, expiredReasonText, safeUrl
} from "../utils/jobFormat";

function JobDetailsModal({ job, onClose, onSave, onTrack }) {
    const navigate = useNavigate();

    // close on Escape
    useEffect(() => {
        const onKey = (e) => e.key === "Escape" && onClose();

        window.addEventListener("keydown", onKey);

        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);

    if (!job) return null;

    const source = job.source || "manual";
    const applyUrl = safeUrl(job.applyUrl);
    const isSaved = job.saved !== false;

    const facts = [
        ["Location", job.location || "Not specified"],
        ["Work type", WORKPLACE_LABELS[job.workplaceType] || "Not specified"],
        ["Employment", EMPLOYMENT_LABELS[job.employmentType] || "Not specified"],
        ["Salary", formatSalary(job.salary)],
        ["Experience", formatExperience(job.experience)],
        ["Posted", formatDate(job.postedAt)],
        ["Apply by", formatDate(job.deadline, "Not specified")],
        ["Department", job.department || "Not specified"],
        ["Source", SOURCE_LABELS[source] || source],
        ["Listing ID", job.externalId || "—"]
    ];

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div
                className="modal"
                role="dialog"
                aria-modal="true"
                aria-label={`${job.role} at ${job.company}`}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <div>
                        <h2>{job.role}</h2>
                        <p>{job.company}</p>
                    </div>

                    <button
                        type="button"
                        className="modal-close"
                        onClick={onClose}
                        aria-label="Close"
                    >
                        ×
                    </button>
                </div>

                {job.status === "expired" && (
                    <p className="error-message">
                        {expiredReasonText(job.expiredReason)}
                    </p>
                )}

                <dl className="facts">
                    {facts.map(([label, value]) => (
                        <div key={label}>
                            <dt>{label}</dt>
                            <dd>{value}</dd>
                        </div>
                    ))}
                </dl>

                {job.salary?.isEstimated && (
                    <p className="hint-text">
                        This salary is an estimate by Adzuna, not a figure
                        published by the employer.
                    </p>
                )}

                {job.skills?.length > 0 && (
                    <>
                        <h3>Skills mentioned</h3>
                        <div className="chip-list">
                            {job.skills.map((s) => (
                                <span className="chip" key={s}>{s}</span>
                            ))}
                        </div>
                    </>
                )}

                <h3>Description</h3>

                {job.descriptionTruncated && (
                    <p className="hint-text">
                        The source only provides a preview of this description.
                        Open the original posting for the full text.
                    </p>
                )}

                <div className="description-box">
                    {job.description || "No description provided."}
                </div>

                <div className="button-group modal-actions">
                    {applyUrl && (
                        <a
                            className="link-button"
                            href={applyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                        >
                            Apply on {SOURCE_LABELS[source] === "Added by you" ? "website" : "original site"} ↗
                        </a>
                    )}

                    {source !== "manual" && (
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={() => onSave(job)}
                        >
                            {isSaved ? "Saved ✓" : "Save job"}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => navigate(`/practice?job=${job._id}`)}
                    >
                        🎯 Prepare for interview
                    </button>

                    <button
                        type="button"
                        onClick={() => onTrack(job)}
                        disabled={job.tracked}
                    >
                        {job.tracked ? "Tracking ✓" : "Track application"}
                    </button>
                </div>

                {source === "adzuna" && (
                    <p className="hint-text">Jobs by Adzuna</p>
                )}
            </div>
        </div>
    );
}

export default JobDetailsModal;
