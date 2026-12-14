// Rule-based resume check. Every issue comes from a visible test on the resume
// text (no invented scores). Works for resumes uploaded before this existed,
// because it runs on the stored text.

const has = (re, text) => re.test(text);

const SECTIONS = [
    ["Education", /\b(education|academic|qualification)/i],
    ["Experience or internships", /\b(experience|internship|employment|work history)/i],
    ["Projects", /\bprojects?\b/i],
    ["Skills", /\b(skills|technologies|tech stack)\b/i]
];

const pct = (n, max) => Math.max(0, Math.min(100, Math.round((n / max) * 100)));

const analyzeResume = (text = "", skills = [], roles = []) => {
    const words = text.split(/\s+/).filter(Boolean).length;

    // ---- 1. Contact & structure ----
    const structure = [];
    let structurePoints = 0;
    const structureMax = 3 + SECTIONS.length;

    if (has(/[\w.+-]+@[\w-]+\.[\w.]+/, text)) structurePoints++;
    else structure.push(["Email missing", "Recruiters need an email address at the top of your resume."]);

    if (has(/(\+?\d[\d\s().-]{8,}\d)/, text)) structurePoints++;
    else structure.push(["Phone number missing", "Add a phone number so recruiters can reach you quickly."]);

    if (has(/(linkedin\.com|github\.com|gitlab\.com|behance\.net|portfolio)/i, text)) structurePoints++;
    else structure.push(["LinkedIn or GitHub link missing", "A profile or portfolio link lets recruiters see your work."]);

    for (const [name, re] of SECTIONS) {
        if (has(re, text)) structurePoints++;
        else structure.push([`${name} section not found`, `Add a clearly labelled "${name}" heading so it is easy to scan.`]);
    }

    // ---- 2. Measurable results ----
    const noYears = text.replace(/\b(19|20)\d{2}\b/g, "");
    const numbers = (noYears.match(/\d+(\.\d+)?\s?%|\b\d+\s?(x|\+)|\b\d{3,}\b|\$\s?\d+|₹\s?\d+/g) || []).length;
    const measurable = [];

    if (numbers < 3) {
        measurable.push([
            "Few measurable results",
            "Add numbers to your bullets, e.g. \"cut page load time by 30%\" or \"built an app used by 200 students\"."
        ]);
    }

    // ---- 3. Keyword usage ----
    const keywords = [];

    if (skills.length < 8) {
        keywords.push([
            `Only ${skills.length} recognised skill${skills.length === 1 ? "" : "s"}`,
            "List more of the tools and technologies you use (languages, frameworks, databases, cloud)."
        ]);
    }

    if (roles.length === 0) {
        keywords.push([
            "No clear target role",
            "Add a headline such as \"Full Stack Developer\" so matching can tell what you are applying for."
        ]);
    }

    // ---- 4. Length ----
    const length = [];

    if (words < 200) length.push(["Resume is very short", `Only about ${words} words. Add detail about projects and experience.`]);
    else if (words > 900) length.push(["Resume is long", `About ${words} words. Aim for one or two pages.`]);

    const categories = [
        { key: "structure", label: "Contact & structure", weight: 0.35, score: pct(structurePoints, structureMax), issues: structure },
        { key: "results", label: "Measurable results", weight: 0.25, score: pct(numbers, 5), issues: measurable },
        { key: "keywords", label: "Keyword usage", weight: 0.25, score: Math.round((pct(skills.length, 12) * 0.7) + (roles.length ? 30 : 0)), issues: keywords },
        { key: "length", label: "Length", weight: 0.15, score: length.length ? 40 : 100, issues: length }
    ].map((c) => ({
        ...c,
        issues: c.issues.map(([title, detail]) => ({ title, detail }))
    }));

    const score = Math.round(categories.reduce((sum, c) => sum + c.score * c.weight, 0));

    return {
        score,
        words,
        issueCount: categories.reduce((n, c) => n + c.issues.length, 0),
        categories
    };
};

module.exports = { analyzeResume };
