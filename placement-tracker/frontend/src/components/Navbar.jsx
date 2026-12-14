import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function Navbar() {
    const { logout } = useAuth();
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    return (
        <nav className="navbar">
            <h2 className="navbar-title">
                Placement Tracker
            </h2>

            <div className="navbar-links">
                <Link to="/dashboard">Dashboard</Link>
                <Link to="/find-jobs">Find Jobs</Link>
                <Link to="/jobs">Jobs</Link>
                <Link to="/applications">Applications</Link>
                <Link to="/interviews">Interviews</Link>
                <Link to="/resume">Resume</Link>

                <button onClick={handleLogout}>
                    Logout
                </button>
            </div>
        </nav>
    );
}

export default Navbar;