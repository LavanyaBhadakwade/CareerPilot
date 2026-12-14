import { useEffect, useState } from "react";
import api from "../services/api";
import Navbar from "../components/Navbar";

function Dashboard() {
    const [stats, setStats] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const response = await api.get("/dashboard");
                setStats(response.data);
            } catch (error) {
                setError(
                    error.response?.data?.message ||
                    "Failed to load dashboard"
                );
            }
        };

        fetchStats();
    }, []);

    if (error) {
        return <p>{error}</p>;
    }

    if (!stats) {
        return <p>Loading dashboard...</p>;
    }

    return (
        <div className="dashboard">
            <Navbar />

            <div className="dashboard-content">
                <h1>Dashboard</h1>

                <div className="stats-container">

                    <div className="stat-card">
                        <h2>Total Jobs</h2>
                        <p>{stats.totalJobs}</p>
                    </div>

                    <div className="stat-card">
                        <h2>Total Applications</h2>
                        <p>{stats.totalApplications}</p>
                    </div>

                    <div className="stat-card">
                        <h2>Total Interviews</h2>
                        <p>{stats.totalInterviews}</p>
                    </div>

                </div>

                <h2>Applications by Status</h2>

                <div className="status-container">

                    <div className="status-card">
                        <h3>Applied</h3>
                        <p>{stats.applicationsByStatus.Applied}</p>
                    </div>

                    <div className="status-card">
                        <h3>OA</h3>
                        <p>{stats.applicationsByStatus.OA}</p>
                    </div>

                    <div className="status-card">
                        <h3>Interview</h3>
                        <p>{stats.applicationsByStatus.Interview}</p>
                    </div>

                    <div className="status-card">
                        <h3>Selected</h3>
                        <p>{stats.applicationsByStatus.Selected}</p>
                    </div>

                    <div className="status-card">
                        <h3>Rejected</h3>
                        <p>{stats.applicationsByStatus.Rejected}</p>
                    </div>

                </div>
            </div>
        </div>
    );
}

export default Dashboard;