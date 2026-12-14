import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

function Interviews() {
    const [interviews, setInterviews] = useState([]);
    const [status, setStatus] = useState("");
    const [error, setError] = useState("");
    const [applications, setApplications] = useState([]);
    const [selectedApplication, setSelectedApplication] = useState("");
    const [interviewDate, setInterviewDate] = useState("");
    const [interviewType, setInterviewType] = useState("Technical");
    const [interviewStatus, setInterviewStatus] = useState("Scheduled");
    const [notes, setNotes] = useState("");
    const [editingInterview, setEditingInterview] = useState(null);

    const fetchApplications = async () => {
        try {
            const response = await api.get("/applications");
            setApplications(response.data);
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to load applications"
            );
        }
    };

    const fetchInterviews = async () => {
        try {
            const response = await api.get("/interviews");
            setInterviews(response.data);
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to load interviews"
            );
        }
    };

    const handleAddInterview = async (e) => {
    e.preventDefault();

    setError("");

        try {
            await api.post("/interviews", {
                application: selectedApplication,
                date: new Date(interviewDate).toISOString(),
                type: interviewType,
                status: interviewStatus,
                notes
            });

            setSelectedApplication("");
            setInterviewDate("");
            setInterviewType("Technical");
            setInterviewStatus("Scheduled");
            setNotes("");

            fetchInterviews();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to create interview"
            );
        }
    };

    const handleUpdateInterview = async (e) => {
        e.preventDefault();

        try {
            await api.put(`/interviews/${editingInterview._id}`, {
                date: new Date(editingInterview.date).toISOString(),
                type: editingInterview.type,
                status: editingInterview.status,
                notes: editingInterview.notes
            });

            setEditingInterview(null);
            fetchInterviews();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to update interview"
            );
        }
    };

    const handleDeleteInterview = async (id) => {
        try {
            await api.delete(`/interviews/${id}`);
            fetchInterviews();
        } catch (error) {
            setError(
                error.response?.data?.message ||
                "Failed to delete interview"
            );
        }
    };

    useEffect(() => {
        fetchInterviews();
        fetchApplications();
    }, []);

    const filteredInterviews = status
        ? interviews.filter(
              (interview) => interview.status === status
          )
        : interviews;

    return (
        <div className="page">
            <Navbar />

            <div className="page-content">

                <h1>Interviews</h1>

                {/* Add Interview */}
                <div className="form-card">
                    <h2>Add Interview</h2>

                    <form
                        className="interview-form"
                        onSubmit={handleAddInterview}
                    >
                        <select
                            value={selectedApplication}
                            onChange={(e) =>
                                setSelectedApplication(e.target.value)
                            }
                        >
                            <option value="">
                                Select Application
                            </option>

                            {applications.map((application) => (
                                <option
                                    key={application._id}
                                    value={application._id}
                                >
                                    {application.job?.company} -{" "}
                                    {application.job?.role}
                                </option>
                            ))}
                        </select>

                        <input
                            type="datetime-local"
                            value={interviewDate}
                            onChange={(e) =>
                                setInterviewDate(e.target.value)
                            }
                        />

                        <select
                            value={interviewType}
                            onChange={(e) =>
                                setInterviewType(e.target.value)
                            }
                        >
                            <option value="OA">OA</option>
                            <option value="Technical">
                                Technical
                            </option>
                            <option value="HR">HR</option>
                            <option value="Managerial">
                                Managerial
                            </option>
                        </select>

                        <select
                            value={interviewStatus}
                            onChange={(e) =>
                                setInterviewStatus(e.target.value)
                            }
                        >
                            <option value="Scheduled">
                                Scheduled
                            </option>
                            <option value="Completed">
                                Completed
                            </option>
                            <option value="Cancelled">
                                Cancelled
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
                            Add Interview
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
                            All Interviews
                        </option>
                        <option value="Scheduled">
                            Scheduled
                        </option>
                        <option value="Completed">
                            Completed
                        </option>
                        <option value="Cancelled">
                            Cancelled
                        </option>
                    </select>
                </div>

                {error && (
                    <p className="error-message">
                        {error}
                    </p>
                )}

                {/* Edit Interview */}
                {editingInterview && (
                    <div className="form-card edit-card">
                        <h2>Edit Interview</h2>

                        <form
                            className="interview-form"
                            onSubmit={handleUpdateInterview}
                        >
                            <p className="edit-interview-info">
                                Application:{" "}
                                {editingInterview.application?.job?.company}{" "}
                                -{" "}
                                {editingInterview.application?.job?.role}
                            </p>

                            <input
                                type="datetime-local"
                                value={
                                    editingInterview.date
                                        ? new Date(
                                              editingInterview.date
                                          )
                                              .toLocaleString(
                                                  "sv-SE",
                                                  {
                                                      timeZone:
                                                          "Asia/Kolkata"
                                                  }
                                              )
                                              .replace(" ", "T")
                                              .slice(0, 16)
                                        : ""
                                }
                                onChange={(e) =>
                                    setEditingInterview({
                                        ...editingInterview,
                                        date: e.target.value
                                    })
                                }
                            />

                            <select
                                value={editingInterview.type}
                                onChange={(e) =>
                                    setEditingInterview({
                                        ...editingInterview,
                                        type: e.target.value
                                    })
                                }
                            >
                                <option value="OA">OA</option>
                                <option value="Technical">
                                    Technical
                                </option>
                                <option value="HR">HR</option>
                                <option value="Managerial">
                                    Managerial
                                </option>
                            </select>

                            <select
                                value={editingInterview.status}
                                onChange={(e) =>
                                    setEditingInterview({
                                        ...editingInterview,
                                        status: e.target.value
                                    })
                                }
                            >
                                <option value="Scheduled">
                                    Scheduled
                                </option>
                                <option value="Completed">
                                    Completed
                                </option>
                                <option value="Cancelled">
                                    Cancelled
                                </option>
                            </select>

                            <input
                                type="text"
                                placeholder="Notes"
                                value={
                                    editingInterview.notes || ""
                                }
                                onChange={(e) =>
                                    setEditingInterview({
                                        ...editingInterview,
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
                                        setEditingInterview(null)
                                    }
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Interviews List */}
                <div className="interviews-list">
                    <h2>Your Interviews</h2>

                    {filteredInterviews.length === 0 ? (
                        <p>No interviews found.</p>
                    ) : (
                        filteredInterviews.map((interview) => (
                            <div
                                className="interview-card"
                                key={interview._id}
                            >
                                <div className="interview-info">
                                    <h3>
                                        {
                                            interview.application?.job
                                                ?.company
                                        }
                                    </h3>

                                    <p>
                                        <strong>Role:</strong>{" "}
                                        {
                                            interview.application?.job
                                                ?.role
                                        }
                                    </p>

                                    <p>
                                        <strong>Date:</strong>{" "}
                                        {new Date(
                                            interview.date
                                        ).toLocaleString()}
                                    </p>

                                    <p>
                                        <strong>Type:</strong>{" "}
                                        {interview.type}
                                    </p>

                                    <p>
                                        <strong>Status:</strong>{" "}
                                        <span className="status-badge">
                                            {interview.status}
                                        </span>
                                    </p>

                                    {interview.notes && (
                                        <p>
                                            <strong>Notes:</strong>{" "}
                                            {interview.notes}
                                        </p>
                                    )}
                                </div>

                                <div className="button-group">
                                    <button
                                        onClick={() =>
                                            setEditingInterview(
                                                interview
                                            )
                                        }
                                    >
                                        Edit
                                    </button>

                                    <button
                                        className="delete-button"
                                        onClick={() =>
                                            handleDeleteInterview(
                                                interview._id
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

export default Interviews;