import { Link } from "react-router-dom";
import "./AuthLayout.css";

const PATHS = {
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    lock: <><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
    eyeoff: <><path d="M17.9 17.9A10 10 0 0 1 12 19C5.5 19 2 12 2 12a18 18 0 0 1 4.1-5.1M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-2.2 3.2" /><path d="M1 1l22 22" /></>,
    briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></>,
    chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
    check: <path d="M5 12l5 5 9-10" />,
    alert: <><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></>
};

export const Icon = ({ name, size = 18 }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
    >
        {PATHS[name]}
    </svg>
);

const Logo = ({ light }) => (
    <Link to="/login" className={`au-logo ${light ? "au-logo-light" : ""}`} aria-label="Career Pilot home">
        <span className="au-logo-mark">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                <polygon points="3,12 21,4 14,20 11,14" fill="currentColor" />
            </svg>
        </span>
        <span>Career Pilot</span>
    </Link>
);

// One labelled input with a leading icon and an optional trailing control (e.g. show/hide password)
export const Field = ({ id, label, icon, right, hint, ...inputProps }) => (
    <div className="au-field">
        <label htmlFor={id}>{label}</label>
        <div className="au-input">
            {icon && <span className="au-input-icon"><Icon name={icon} /></span>}
            <input id={id} {...inputProps} />
            {right}
        </div>
        {hint}
    </div>
);

export const Alert = ({ kind = "error", children }) => (
    <div className={`au-alert au-alert-${kind}`} role={kind === "error" ? "alert" : "status"}>
        <Icon name={kind === "error" ? "alert" : "check"} size={18} />
        <span>{children}</span>
    </div>
);

const FEATURES = [
    { icon: "briefcase", title: "Track every application", text: "Jobs, applications and interviews in one place." },
    { icon: "chat", title: "Practise interviews with AI", text: "Questions built from your resume and the job, with instant feedback." },
    { icon: "search", title: "Find jobs that fit", text: "Match your skills to live openings." }
];

function AuthLayout({ title, subtitle, children, footer }) {
    return (
        <div className="au-page">
            <aside className="au-brand">
                <div className="au-orb au-orb-1" />
                <div className="au-orb au-orb-2" />

                <Logo light />

                <div className="au-hero">
                    <h2>Plan your next move with confidence.</h2>
                    <p>From the first application to the final interview round, Career Pilot keeps your job search organised.</p>

                    <ul className="au-features">
                        {FEATURES.map((f) => (
                            <li key={f.title}>
                                <span className="au-feature-icon"><Icon name={f.icon} /></span>
                                <span>
                                    <strong>{f.title}</strong>
                                    <small>{f.text}</small>
                                </span>
                            </li>
                        ))}
                    </ul>

                    <div className="au-preview" aria-hidden="true">
                        <div className="au-preview-top">
                            <span>Mock interview · Technical</span>
                            <span className="au-preview-tag">Example</span>
                        </div>
                        <div className="au-preview-row">
                            <b>82<small>/100</small></b>
                            <span className="au-preview-delta">+14 vs last attempt</span>
                        </div>
                        <div className="au-preview-bar"><i style={{ width: "82%" }} /></div>
                    </div>
                </div>

                <p className="au-brand-foot">© {new Date().getFullYear()} Career Pilot</p>
            </aside>

            <main className="au-main">
                <div className="au-mobile-logo"><Logo /></div>

                <section className="au-card">
                    <h1>{title}</h1>
                    <p className="au-sub">{subtitle}</p>
                    {children}
                </section>

                <p className="au-foot">{footer}</p>
            </main>
        </div>
    );
}

export default AuthLayout;
