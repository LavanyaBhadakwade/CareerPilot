import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import Navbar from "../components/Navbar";
import { SOURCE_LABELS, formatSalary, safeUrl } from "../utils/jobFormat";

function Jobs() {
    const [jobs, setJobs] = useState([]);
    const [search, setSearch] = useState("");
    const [location, setLocation] = useState("");
    const [error, setError] = useState("");
    const [company, setCompany] = useState("");
    const [role, setRole] = useState("");
    const [jobLocation, setJobLocation] = useState("");
    const [description, setDescription] = useState("");
    const navigate = useNavigate();
    const [editingJob, setEditingJob] = useState(null);

    const fetchJobs = async () => {
        try {
            const params = {};

            if (search) {
                params.search = search;
            }

            if (location) {
                params.location = location;
            }

            const response = await api.get("/jobs", {
                params
            });

            setJobs(response.data);
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to load jobs"
            );
        }
    };

    const handleAddJob = async (e) => {
    e.preventDefault();

    setError("");

        try {
            await api.post("/jobs", {
                company,
                role,
                location: jobLocation,
                description
            });

            setCompany("");
            setRole("");
            setJobLocation("");
            setDescription("");

            fetchJobs();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to create job"
            );
        }
    };

    const handleUpdateJob = async (e) => {
        e.preventDefault();

        try {
            await api.put(`/jobs/${editingJob._id}`, {
                company: editingJob.company,
                role: editingJob.role,
                location: editingJob.location,
                description: editingJob.description
            });

            setEditingJob(null);
            fetchJobs();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to update job"
            );
        }
    };

    const handleDeleteJob = async (id) => {
        try {
            await api.delete(`/jobs/${id}`);
            fetchJobs();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to delete job"
            );
        }
    };

    useEffect(() => {
        fetchJobs();
    }, [search, location]);

    return (
        <div className="page">
            <Navbar />

            <div className="page-content">

                <h1>Jobs</h1>

                {/* Add Job */}
                <div className="form-card">
                    <h2>Add New Job</h2>

                    <form
                        className="job-form"
                        onSubmit={handleAddJob}
                    >
                        <input
                            type="text"
                            placeholder="Company"
                            value={company}
                            onChange={(e) =>
                                setCompany(e.target.value)
                            }
                        />

                        <input
                            type="text"
                            placeholder="Role"
                            value={role}
                            onChange={(e) =>
                                setRole(e.target.value)
                            }
                        />

                        <input
                            type="text"
                            placeholder="Location"
                            value={jobLocation}
                            onChange={(e) =>
                                setJobLocation(e.target.value)
                            }
                        />

                        <textarea
                            placeholder="Job description or required skills (used to match your resume)"
                            value={description}
                            onChange={(e) =>
                                setDescription(e.target.value)
                            }
                        />

                        <button type="submit">
                            Add Job
                        </button>
                    </form>
                </div>

                {/* Search */}
                <div className="search-container">
                    <input
                        type="text"
                        placeholder="Search company or role"
                        value={search}
                        onChange={(e) =>
                            setSearch(e.target.value)
                        }
                    />

                    <input
                        type="text"
                        placeholder="Filter by location"
                        value={location}
                        onChange={(e) =>
                            setLocation(e.target.value)
                        }
                    />
                </div>

                {error && (
                    <p className="error-message">
                        {error}
                    </p>
                )}

                {/* Edit Job */}
                {editingJob && (
                    <div className="form-card edit-card">
                        <h2>Edit Job</h2>

                        <form
                            className="job-form"
                            onSubmit={handleUpdateJob}
                        >
                            <input
                                type="text"
                                value={editingJob.company}
                                onChange={(e) =>
                                    setEditingJob({
                                        ...editingJob,
                                        company: e.target.value
                                    })
                                }
                            />

                            <input
                                type="text"
                                value={editingJob.role}
                                onChange={(e) =>
                                    setEditingJob({
                                        ...editingJob,
                                        role: e.target.value
                                    })
                                }
                            />

                            <input
                                type="text"
                                value={editingJob.location}
                                onChange={(e) =>
                                    setEditingJob({
                                        ...editingJob,
                                        location: e.target.value
                                    })
                                }
                            />

                            <textarea
                                placeholder="Job description or required skills"
                                value={editingJob.description || ""}
                                onChange={(e) =>
                                    setEditingJob({
                                        ...editingJob,
                                        description: e.target.value
                                    })
                                }
                            />

                            <div className="button-group">
                                <button type="submit">
                                    Save Changes
                                </button>

                                <button
                                    type="button"
                                    className="secondary-button"
                                    onClick={() =>
                                        setEditingJob(null)
                                    }
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Jobs List */}
                <div className="jobs-list">
                    <h2>Your Jobs</h2>

                    {jobs.length === 0 ? (
                        <p>No jobs found.</p>
                    ) : (
                        jobs.map((job) => (
                            <div
                                className="job-card"
                                key={job._id}
                            >
                                <div>
                                    <h3>{job.company}</h3>
                                    <p>{job.role}</p>
                                    <p>{job.location}</p>
                                    {job.source && job.source !== "manual" && (
                                        <p className="job-description">
                                            <span className="badge badge-source">
                                                {SOURCE_LABELS[job.source] || job.source}
                                            </span>
                                            {job.status === "expired" && (
                                                <span className="badge badge-closed">Closed</span>
                                            )}
                                            {" "}{formatSalary(job.salary)}
                                            {safeUrl(job.applyUrl) && (
                                                <>
                                                    {" · "}
                                                    <a
                                                        href={safeUrl(job.applyUrl)}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                    >
                                                        Apply ↗
                                                    </a>
                                                </>
                                            )}
                                        </p>
                                    )}
                                    {job.description && (
                                        <p className="job-description">
                                            {job.description.length > 160
                                                ? job.description.slice(0, 160) + "..."
                                                : job.description}
                                        </p>
                                    )}
                                </div>

                                <div className="button-group">
                                    <button onClick={() => navigate(`/practice?job=${job._id}`)}>
                                        Prepare
                                    </button>

                                    {(!job.source || job.source === "manual") && (
                                        <button
                                            onClick={() =>
                                                setEditingJob(job)
                                            }
                                        >
                                            Edit
                                        </button>
                                    )}

                                    <button
                                        className="delete-button"
                                        onClick={() =>
                                            handleDeleteJob(job._id)
                                        }
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

            </div>
        </div>
    );
}

export default Jobs;