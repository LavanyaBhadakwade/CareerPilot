import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Small inline icons (no extra package needed)
const ICONS = {
    dashboard: <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></>,
    find: <><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>,
    jobs: <><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></>,
    applications: <><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></>,
    interviews: <><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></>,
    practice: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></>,
    resume: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></>,
    logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></>
};

const LINKS = [
    ["/dashboard", "Dashboard", "dashboard"],
    ["/find-jobs", "Find Jobs", "find"],
    ["/jobs", "My Jobs", "jobs"],
    ["/applications", "Applications", "applications"],
    ["/interviews", "Interviews", "interviews"],
    ["/practice", "Practice", "practice"],
    ["/resume", "Resume", "resume"]
];

function Icon({ name }) {
    return (
        <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {ICONS[name]}
        </svg>
    );
}

function Navbar() {
    const { logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    return (
        <nav className="navbar">
            <div className="navbar-brand">
                <span className="brand-mark">P</span>
                <h2 className="navbar-title">Placement Tracker</h2>
            </div>

            <div className="navbar-links">
                {LINKS.map(([to, label, icon]) => (
                    <NavLink
                        key={to}
                        to={to}
                        className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}
                    >
                        <Icon name={icon} />
                        {label}
                    </NavLink>
                ))}
            </div>

            <button className="nav-logout" onClick={handleLogout}>
                <Icon name="logout" />
                Logout
            </button>
        </nav>
    );
}

export default Navbar;
