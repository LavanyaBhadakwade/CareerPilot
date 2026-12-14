const crypto = require("crypto");
const { extractSkills } = require("../../utils/skillExtractor");

const MAX_DESCRIPTION = 15000;

// ---------- text cleanup ----------

const ENTITIES = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘",
    ldquo: "“", rdquo: "”", bull: "•", copy: "©", reg: "®", trade: "™"
};

const decodeEntities = (text) =>
    String(text).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
        if (entity[0] === "#") {
            const hex = entity[1].toLowerCase() === "x";
            const code = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);

            return Number.isFinite(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : match;
        }

        return ENTITIES[entity.toLowerCase()] ?? match;
    });

// Greenhouse sends HTML with its tags written as entities (&lt;p&gt;), so it
// has to be unescaped once before the tags can be removed.
const htmlToText = (input = "") => {
    let text = String(input || "");

    if (!/<[a-z!/]/i.test(text) && /&lt;[a-z/]/i.test(text)) {
        text = decodeEntities(text);
    }

    text = text
        .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/(p|div|h[1-6]|ul|ol|tr|section)>/gi, "\n\n")
        .replace(/<li[^>]*>/gi, "\n• ")
        .replace(/<[^>]+>/g, "");

    return decodeEntities(text)
        .replace(/[ \t\f\v\u00a0]+/g, " ")
        .replace(/ *\n */g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
};

// For one-line fields such as titles
const cleanLine = (input = "") => htmlToText(input).replace(/\s+/g, " ").trim();

// ---------- classification ----------

const normalizeEmploymentType = (raw, title = "") => {
    const s = String(raw || "").toLowerCase().replace(/[^a-z]/g, "");

    if (/intern/.test(s)) return "internship";
    if (s === "fulltime" || s === "permanent") return "full_time";
    if (s === "parttime") return "part_time";
    if (/contract|freelance|consult/.test(s)) return "contract";
    if (/temp|seasonal/.test(s)) return "temporary";
    if (s) return "other";
    if (/\bintern(ship)?\b/i.test(title)) return "internship";

    return null;
};

// Uses the source's own field first, then only the title/location text
// (not the description, where "remote" shows up in unrelated sentences).
const detectWorkplace = ({ explicit, isRemote, location = "", title = "" }) => {
    const e = String(explicit || "").toLowerCase().replace(/[^a-z]/g, "");

    if (e === "remote") return "remote";
    if (e === "hybrid") return "hybrid";
    if (e === "onsite" || e === "office") return "onsite";
    if (isRemote === true) return "remote";

    const text = `${location} ${title}`.toLowerCase();

    if (/\bhybrid\b/.test(text)) return "hybrid";
    if (/\bremote\b|work from home|\bwfh\b/.test(text)) return "remote";

    return null;
};

const normalizePeriod = (raw) => {
    const s = String(raw || "").toLowerCase();

    if (/hour/.test(s)) return "hourly";
    if (/day|daily/.test(s)) return "daily";
    if (/week/.test(s)) return "weekly";
    if (/month/.test(s)) return "monthly";
    if (/year|annual/.test(s)) return "yearly";

    return null;
};

const PERIODS_PER_YEAR = {
    hourly: 2080, daily: 260, weekly: 52, monthly: 12, yearly: 1
};

const buildSalary = ({ min, max, currency, period, isEstimated = false, text }) => {
    const lo = Number.isFinite(Number(min)) && Number(min) > 0 ? Number(min) : null;
    const hi = Number.isFinite(Number(max)) && Number(max) > 0 ? Number(max) : null;

    if (lo === null && hi === null) {
        return null;
    }

    const factor = period ? PERIODS_PER_YEAR[period] : null;

    return {
        min: lo ?? hi,
        max: hi ?? lo,
        currency: currency ? String(currency).toUpperCase() : null,
        period: period || null,
        annualMin: factor && (lo ?? hi) ? Math.round((lo ?? hi) * factor) : null,
        annualMax: factor && (hi ?? lo) ? Math.round((hi ?? lo) * factor) : null,
        isEstimated: Boolean(isEstimated),
        text: text ? cleanLine(text).slice(0, 200) : null
    };
};

// "5+ years of experience", "3-5 years experience", "experience: 2 years"
const extractExperience = (title = "", description = "") => {
    const text = String(description).replace(/\s+/g, " ");

    const before = /(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*(\d{1,2})\s*\+?\s*)?(?:years?|yrs?)\b[^.\n]{0,60}?experience/i;
    const after = /experience[^.\n]{0,40}?(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*(\d{1,2})\s*\+?\s*)?(?:years?|yrs?)\b/i;

    const match = text.match(before) || text.match(after);

    if (match) {
        const minYears = Number(match[1]);
        const maxYears = match[2] ? Number(match[2]) : null;

        if (minYears <= 40 && (maxYears === null || maxYears <= 40)) {
            return {
                text: match[0].trim().slice(0, 120),
                minYears,
                maxYears
            };
        }
    }

    if (/\b(freshers?|entry[- ]level|new grads?)\b/i.test(`${title} ${text.slice(0, 600)}`)) {
        return { text: "Entry level", minYears: 0, maxYears: null };
    }

    return null;
};

// ---------- duplicate detection ----------

const COMPANY_SUFFIX =
    /\b(inc|llc|ltd|limited|pvt|private|corp|corporation|co|gmbh|plc|technologies|technology|labs)\b/g;

const normalizeName = (value) =>
    String(value || "")
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/[^a-z0-9 ]/g, " ")
        .replace(COMPANY_SUFFIX, " ")
        .replace(/\s+/g, " ")
        .trim();

const normalizeTitle = (value) =>
    String(value || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

const firstPlace = (location) =>
    String(location || "").toLowerCase().split(/[,\-–(/]/)[0].replace(/\s+/g, " ").trim();

const fingerprint = ({ company, role, location }) =>
    crypto
        .createHash("sha1")
        .update(`${normalizeName(company)}|${normalizeTitle(role)}|${firstPlace(location)}`)
        .digest("hex");

// ---------- final shape ----------

const toDate = (value) => {
    if (value === null || value === undefined || value === "") return null;

    const date = new Date(typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value);

    return Number.isNaN(date.getTime()) ? null : date;
};

// Every provider returns its jobs through this, so all sources share one shape.
const finalizeJob = (partial) => {
    const description = (partial.description || "").slice(0, MAX_DESCRIPTION);
    const role = cleanLine(partial.role) || "Untitled role";
    const company = cleanLine(partial.company) || "Unknown company";
    const location = cleanLine(partial.location) || null;

    return {
        source: partial.source,
        externalId: String(partial.externalId),
        boardKey: partial.boardKey,
        company,
        role,
        location,
        description,
        descriptionTruncated: Boolean(partial.descriptionTruncated),
        skills: extractSkills(`${role} ${description}`),
        department: partial.department ? cleanLine(partial.department) : null,
        employmentType: partial.employmentType || null,
        workplaceType: partial.workplaceType || null,
        salary: partial.salary || null,
        experience: extractExperience(role, description),
        postedAt: toDate(partial.postedAt),
        deadline: toDate(partial.deadline),
        applyUrl: safeHttpUrl(partial.applyUrl),
        fingerprint: fingerprint({ company, role, location })
    };
};

// Job URLs come from third parties; only plain web links are ever stored
const safeHttpUrl = (value) => {
    try {
        const url = new URL(String(value));

        return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
    } catch {
        return null;
    }
};

const prettifyToken = (token) =>
    String(token)
        .replace(/[-_.]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
        .trim();

module.exports = {
    htmlToText,
    cleanLine,
    decodeEntities,
    normalizeEmploymentType,
    detectWorkplace,
    normalizePeriod,
    buildSalary,
    extractExperience,
    fingerprint,
    finalizeJob,
    prettifyToken,
    safeHttpUrl,
    toDate
};
