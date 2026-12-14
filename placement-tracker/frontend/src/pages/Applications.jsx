import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

function Applications() {
    const [applications, setApplications] = useState([]);
    const [status, setStatus] = useState("");
    const [error, setError] = useState("");
    const [jobs, setJobs] = useState([]);
    const [selectedJob, setSelectedJob] = useState("");
    const [applicationStatus, setApplicationStatus] = useState("Applied");
    const [notes, setNotes] = useState("");
    const [editingApplication, setEditingApplication] = useState(null);

    const fetchJobs = async () => {
        try {
            const response = await api.get("/jobs");
            setJobs(response.data);
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to load jobs"
            );
        }
    };

    const fetchApplications = async () => {
        try {
            const params = {};

            if (status) {
                params.status = status;
            }

            const response = await api.get("/applications", {
                params
            });

            setApplications(response.data);
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to load applications"
            );
        }
    };

    const handleAddApplication = async (e) => {
        e.preventDefault();

        try {
            await api.post("/applications", {
                job: selectedJob,
                status: applicationStatus,
                notes
            });

            setSelectedJob("");
            setApplicationStatus("Applied");
            setNotes("");

            fetchApplications();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to create application"
            );
        }
    };

    const handleUpdateApplication = async (e) => {
        e.preventDefault();

        try {
            await api.put(`/applications/${editingApplication._id}`, {
                status: editingApplication.status,
                notes: editingApplication.notes
            });

            setEditingApplication(null);
            fetchApplications();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to update application"
            );
        }
    };

    const handleDeleteApplication = async (id) => {
        try {
            await api.delete(`/applications/${id}`);

            fetchApplications();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to delete application"
            );
        }
    };

    useEffect(() => {
        fetchApplications();
    }, [status]);

    useEffect(() => {
        fetchJobs();
    }, []);

    return (
        <div className="page">
            <Navbar />

            <div className="page-content">

                <h1>Applications</h1>

                {/* Add Application */}
                <div className="form-card">
                    <h2>Add Application</h2>

                    <form
                        className="application-form"
                        onSubmit={handleAddApplication}
                    >
                        <select
                            value={selectedJob}
                            onChange={(e) =>
                                setSelectedJob(e.target.value)
                            }
                        >
                            <option value="">
                                Select Job
                            </option>

                            {jobs.map((job) => (
                                <option
                                    key={job._id}
                                    value={job._id}
                                >
                                    {job.company} - {job.role}
                                </option>
                            ))}
                        </select>

                        <select
                            value={applicationStatus}
                            onChange={(e) =>
                                setApplicationStatus(e.target.value)
                            }
                        >
                            <option value="Applied">Applied</option>
                            <option value="OA">OA</option>
                            <option value="Interview">
                                Interview
                            </option>
                            <option value="Selected">
                                Selected
                            </option>
                            <option value="Rejected">
                                Rejected
                            </option>
                        </select>

                        <input
                            type="text"
                            placeholder="Notes"
                            value={notes}
                            onChange={(e) =>
                                setNotes(e.target.value)
                            }
                        />

                        <button type="submit">
                            Add Application
                        </button>
                    </form>
                </div>

                {/* Filter */}
                <div className="filter-container">
                    <select
                        value={status}
                        onChange={(e) =>
                            setStatus(e.target.value)
                        }
                    >
                        <option value="">
                            All Applications
                        </option>
                        <option value="Applied">Applied</option>
                        <option value="OA">OA</option>
                        <option value="Interview">
                            Interview
                        </option>
                        <option value="Selected">
                            Selected
                        </option>
                        <option value="Rejected">
                            Rejected
                        </option>
                    </select>
                </div>

                {error && (
                    <p className="error-message">
                        {error}
                    </p>
                )}

                {/* Edit Application */}
                {editingApplication && (
                    <div className="form-card edit-card">
                        <h2>Edit Application</h2>

                        <form
                            className="application-form"
                            onSubmit={handleUpdateApplication}
                        >
                            <p className="edit-job-info">
                                Job:{" "}
                                {editingApplication.job?.company} -{" "}
                                {editingApplication.job?.role}
                            </p>

                            <select
                                value={editingApplication.status}
                                onChange={(e) =>
                                    setEditingApplication({
                                        ...editingApplication,
                                        status: e.target.value
                                    })
                                }
                            >
                                <option value="Applied">
                                    Applied
                                </option>
                                <option value="OA">OA</option>
                                <option value="Interview">
                                    Interview
                                </option>
                                <option value="Selected">
                                    Selected
                                </option>
                                <option value="Rejected">
                                    Rejected
                                </option>
                            </select>

                            <input
                                type="text"
                                placeholder="Notes"
                                value={
                                    editingApplication.notes || ""
                                }
                                onChange={(e) =>
                                    setEditingApplication({
                                        ...editingApplication,
                                        notes: e.target.value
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
                                        setEditingApplication(null)
                                    }
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Applications List */}
                <div className="applications-list">
                    <h2>Your Applications</h2>

                    {applications.length === 0 ? (
                        <p>No applications found.</p>
                    ) : (
                        applications.map((application) => (
                            <div
                                className="application-card"
                                key={application._id}
                            >
                                <div className="application-info">
                                    <h3>
                                        {application.job?.company}
                                    </h3>

                                    <p>
                                        <strong>Role:</strong>{" "}
                                        {application.job?.role}
                                    </p>

                                    <p>
                                        <strong>Location:</strong>{" "}
                                        {application.job?.location}
                                    </p>

                                    <p>
                                        <strong>Status:</strong>{" "}
                                        <span className="status-badge">
                                            {application.status}
                                        </span>
                                    </p>

                                    <p>
                                        <strong>Applied:</strong>{" "}
                                        {new Date(
                                            application.appliedDate
                                        ).toLocaleDateString()}
                                    </p>

                                    {application.notes && (
                                        <p>
                                            <strong>Notes:</strong>{" "}
                                            {application.notes}
                                        </p>
                                    )}
                                </div>

                                <div className="button-group">
                                    <button
                                        onClick={() =>
                                            setEditingApplication(
                                                application
                                            )
                                        }
                                    >
                                        Edit
                                    </button>

                                    <button
                                        className="delete-button"
                                        onClick={() =>
                                            handleDeleteApplication(
                                                application._id
                                            )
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

export default Applications;