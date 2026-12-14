// Display helpers for job data. Anything the source did not provide is shown
// as "Not disclosed" / "Not specified" rather than guessed.

export const WORKPLACE_LABELS = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" };

export const EMPLOYMENT_LABELS = {
    full_time: "Full-time",
    part_time: "Part-time",
    contract: "Contract",
    internship: "Internship",
    temporary: "Temporary",
    other: "Other"
};

export const SOURCE_LABELS = {
    manual: "Added by you",
    adzuna: "Adzuna",
    greenhouse: "Greenhouse",
    lever: "Lever",
    ashby: "Ashby"
};

const PERIOD_SUFFIX = {
    yearly: "/yr",
    monthly: "/mo",
    weekly: "/wk",
    daily: "/day",
    hourly: "/hr"
};

const EXPIRED_REASONS = {
    removed_from_board: "The company removed this listing from its careers page.",
    deadline_passed: "The application deadline has passed.",
    not_seen_recently: "This listing hasn't appeared in recent searches, so it may be closed."
};

export const expiredReasonText = (reason) =>
    EXPIRED_REASONS[reason] || "This job is probably no longer open.";

const formatAmount = (value, currency) => {
    const locale = currency === "INR" ? "en-IN" : "en-US";

    try {
        return new Intl.NumberFormat(locale, {
            style: currency ? "currency" : "decimal",
            currency: currency || undefined,
            maximumFractionDigits: 0
        }).format(value);
    } catch {
        return `${currency || ""} ${Math.round(value).toLocaleString()}`.trim();
    }
};

export const formatSalary = (salary) => {
    if (!salary || (!salary.min && !salary.max)) {
        return "Not disclosed";
    }

    const min = formatAmount(salary.min, salary.currency);
    const max = formatAmount(salary.max, salary.currency);
    const range = salary.min === salary.max ? min : `${min} – ${max}`;
    const period = PERIOD_SUFFIX[salary.period] || "";

    return `${range}${period}${salary.isEstimated ? " (est.)" : ""}`;
};

export const formatDate = (value, fallback = "Not specified") => {
    if (!value) return fallback;

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? fallback
        : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

export const formatExperience = (experience) => {
    if (!experience || experience.minYears === undefined || experience.minYears === null) {
        return "Not specified";
    }

    if (experience.text === "Entry level") return "Entry level";

    const { minYears, maxYears } = experience;

    if (maxYears) return `${minYears}–${maxYears} years`;

    return minYears === 0 ? "Entry level" : `${minYears}+ years`;
};

// Job links come from third parties: only plain web links are ever rendered
export const safeUrl = (value) => {
    try {
        const url = new URL(value);

        return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
    } catch {
        return null;
    }
};

export const errorText = (error, fallback) =>
    error?.response?.data?.message || fallback;
