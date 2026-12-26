import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import Navbar from "../components/Navbar";
import "./Dashboard.css";

const greetingWord = (hour) => (hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");

// "lavanya bhadakwade" -> "Lavanya"
const firstName = (name = "") => {
    const first = name.trim().split(/\s+/)[0] || "";

    return first ? first[0].toUpperCase() + first.slice(1) : "";
};

function Dashboard() {
    const [stats, setStats] = useState(null);
    const [error, setError] = useState("");
    const [now, setNow] = useState(new Date());
    const [quoteIndex, setQuoteIndex] = useState(0);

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

    // live clock for the phone, and rotating messages
    useEffect(() => {
        const clock = setInterval(() => setNow(new Date()), 20000);
        const quotes = setInterval(() => setQuoteIndex((i) => i + 1), 4500);

        return () => {
            clearInterval(clock);
            clearInterval(quotes);
        };
    }, []);

    if (error) {
        return (
            <div className="dashboard">
                <Navbar />
                <div className="dashboard-content">
                    <p className="error-message">{error}</p>
                </div>
            </div>
        );
    }

    if (!stats) {
        return (
            <div className="dashboard">
                <Navbar />
                <div className="dashboard-content">
                    <p>Loading dashboard...</p>
                </div>
            </div>
        );
    }

    const name = firstName(stats.userName);
    const greeting = greetingWord(now.getHours());
    const nameSuffix = name ? `, ${name}` : "";

    const messages = [
        `${greeting}${nameSuffix}! 👋 Let's get you one step closer to your dream job.`,
        `Welcome back${nameSuffix}! ✨ Your next opportunity starts here.`,
        "Your journey, your pace.",
        `Ready for your next move${nameSuffix}? Discover, track and prepare.`
    ];
    const current = quoteIndex % messages.length;

    const time = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    const date = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

    return (
        <div className="dashboard">
            <Navbar />

            <div className="dashboard-content">
                <section className="home-hero">
                    <div className="hero-copy">
                        <span className="eyebrow">{greeting}{nameSuffix}! 👋</span>

                        <h1 className="hero-title">
                            Ready for your next <mark>move</mark>{nameSuffix}?
                        </h1>

                        <p className="hero-sub">
                            Discover opportunities, track applications and prepare for what&rsquo;s next.
                        </p>

                        <div className="hero-cta">
                            <Link className="cta-yellow" to="/find-jobs">Find jobs ▸</Link>
                            <Link className="cta-ghost" to="/resume">Check my resume</Link>
                        </div>

                        <div className="hero-stats">
                            <div className="hero-stat"><b>{stats.totalJobs}</b><span>Saved jobs</span></div>
                            <div className="hero-stat"><b>{stats.totalApplications}</b><span>Applications</span></div>
                            <div className="hero-stat"><b>{stats.totalInterviews}</b><span>Interviews</span></div>
                        </div>
                    </div>

                    <div className="phone-wrap">
                        <div className="phone">
                            <div className="phone-top"><span>●●●</span><i /></div>
                            <p className="phone-clock">{time}</p>
                            <p className="phone-date">{date}</p>

                            <div className="notif" key={current}>
                                <small>PLACEMENT TRACKER</small>
                                <p>{messages[current]}</p>
                                {stats.totalInterviews > 0 && <span className="notif-badge">{stats.totalInterviews}</span>}
                            </div>

                            <div className="notif-dots">
                                {messages.map((m, i) => <i key={m} className={i === current ? "on" : ""} />)}
                            </div>
                        </div>
                    </div>
                </section>

                <h2 className="section-title">Start from here</h2>

                <div className="quick-grid">
                    <Link className="quick" to="/find-jobs">
                        <div className="q-ico" style={{ background: "#e3f0e8" }}>🔎</div>
                        <b>Discover jobs</b>
                        <span>Live openings from Adzuna and company career pages.</span>
                    </Link>

                    <Link className="quick" to="/resume">
                        <div className="q-ico" style={{ background: "#f7dcc9" }}>📄</div>
                        <b>Upload your resume</b>
                        <span>Get a quality score and jobs that match your skills.</span>
                    </Link>

                    <Link className="quick" to="/applications">
                        <div className="q-ico" style={{ background: "#f3e3a6" }}>📬</div>
                        <b>Track applications</b>
                        <span>See every application from Applied to Selected.</span>
                    </Link>

                    <Link className="quick" to="/interviews">
                        <div className="q-ico" style={{ background: "#d8d3f0" }}>🗓️</div>
                        <b>Prepare for interviews</b>
                        <span>Keep your rounds and notes in one place.</span>
                    </Link>
                </div>

                <h2 className="section-title">Your progress</h2>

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

                <h2 className="section-title">Applications by Status</h2>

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
