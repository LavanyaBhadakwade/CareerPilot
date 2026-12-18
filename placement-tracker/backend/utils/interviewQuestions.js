// Offline question generator + quick-check evaluator. Used when no AI key is set,
// and as a fallback if the AI call fails. Everything is rule-based and explainable.

// Concept questions per skill. `k` are the ideas a good answer usually mentions.
const BANK = {
    React: [
        ["What is the virtual DOM in React and how does it improve performance?", ["virtual dom", "diff", "reconcil", "re-render", "update"]],
        ["Explain state vs props, and when you would use useEffect.", ["state", "props", "useeffect", "side effect", "dependency"]]
    ],
    JavaScript: [
        ["What is a closure in JavaScript? Give a practical use.", ["closure", "scope", "function", "variable", "private"]],
        ["Explain promises and async/await, and how they differ from callbacks.", ["promise", "async", "await", "callback", "then", "asynchronous"]]
    ],
    TypeScript: [
        ["What does TypeScript add over JavaScript, and when would you use an interface vs a type?", ["type", "interface", "compile", "static", "error"]]
    ],
    "Node.js": [
        ["How does the Node.js event loop work, and why is Node good for I/O-heavy apps?", ["event loop", "non-blocking", "single", "async", "callback", "thread"]],
        ["How do you handle errors in asynchronous Node.js code?", ["try", "catch", "promise", "async", "error", "middleware"]]
    ],
    Express: [
        ["What is middleware in Express? Give an example of where you used it.", ["middleware", "next", "request", "response", "auth", "route"]]
    ],
    "REST API": [
        ["What makes an API RESTful? Explain HTTP methods and common status codes.", ["get", "post", "put", "delete", "status", "stateless", "resource"]]
    ],
    MongoDB: [
        ["When would you embed documents vs reference them in MongoDB?", ["embed", "reference", "relationship", "document", "join", "size"]],
        ["What is an index in MongoDB and what is the trade-off?", ["index", "query", "performance", "write", "storage", "scan"]]
    ],
    SQL: [
        ["Explain the different types of SQL joins with an example.", ["inner", "left", "right", "join", "table", "key"]],
        ["What is normalization and why do indexes speed up queries?", ["normaliz", "redundan", "index", "query", "key"]]
    ],
    Python: [
        ["What is the difference between a list and a tuple, and what are generators useful for?", ["mutable", "immutable", "list", "tuple", "generator", "memory"]]
    ],
    Java: [
        ["Explain the four pillars of OOP with Java examples.", ["encapsulation", "inheritance", "polymorphism", "abstraction", "class"]],
        ["How does a HashMap work internally in Java?", ["hash", "bucket", "collision", "key", "equals", "hashcode"]]
    ],
    OOP: [
        ["What is polymorphism and how is it different from inheritance?", ["polymorphism", "inheritance", "override", "overload", "interface"]]
    ],
    "Data Structures": [
        ["When would you choose a hash map over an array or a linked list?", ["hash", "lookup", "array", "linked list", "o(1)", "complexity"]],
        ["Explain the difference between a stack and a queue with real uses.", ["stack", "queue", "lifo", "fifo", "push", "pop"]]
    ],
    Algorithms: [
        ["What is Big-O notation? Compare binary search with linear search.", ["big-o", "complexity", "log", "linear", "sorted", "time"]]
    ],
    DBMS: [
        ["What are ACID properties in a database?", ["atomic", "consisten", "isolation", "durab", "transaction"]]
    ],
    "Operating Systems": [
        ["What is the difference between a process and a thread? What is a deadlock?", ["process", "thread", "memory", "deadlock", "resource", "lock"]]
    ],
    "Computer Networks": [
        ["What happens when you type a URL into the browser and press enter?", ["dns", "tcp", "http", "request", "server", "response"]]
    ],
    Docker: [
        ["What is the difference between a container and a virtual machine?", ["container", "virtual machine", "kernel", "image", "isolat", "lightweight"]]
    ],
    AWS: [
        ["Name the AWS services you have used and explain what IAM does.", ["ec2", "s3", "lambda", "iam", "permission", "least privilege"]]
    ],
    Git: [
        ["What is the difference between git merge and git rebase? How do you resolve conflicts?", ["merge", "rebase", "history", "conflict", "branch", "commit"]]
    ],
    HTML: [["What is semantic HTML and why does it matter?", ["semantic", "accessib", "seo", "tag", "header"]]],
    CSS: [["Explain the CSS box model and when you would use flexbox vs grid.", ["margin", "padding", "border", "flexbox", "grid", "layout"]]],
    "Machine Learning": [
        ["What is overfitting and how do you prevent it?", ["overfit", "training", "validation", "regulariz", "data", "generaliz"]]
    ],
    "System Design": [
        ["How would you design a URL shortener? Discuss storage and scaling.", ["database", "hash", "cache", "scale", "load balanc", "unique"]]
    ]
};

const BEHAVIORAL = [
    "Tell me about a time you faced a difficult challenge in a project. How did you handle it?",
    "Describe a time you disagreed with a teammate. How did you resolve it?",
    "Tell me about a time you had to learn something new quickly.",
    "Give an example of a deadline you almost missed. What did you do?",
    "Describe a mistake you made and what you learned from it.",
    "Tell me about a time you took the lead on something without being asked."
];

const HR = [
    ["Tell me about yourself.", ["education", "project", "skill", "interest", "goal", "experience"]],
    ["Why do you want to work at {company}?", ["company", "product", "growth", "learn", "role", "culture", "mission"]],
    ["Why are you interested in the {role} role?", ["role", "skill", "interest", "learn", "project", "contribute"]],
    ["What are your strengths and weaknesses?", ["strength", "weakness", "improve", "example", "learn"]],
    ["Where do you see yourself in five years?", ["grow", "goal", "learn", "skill", "team", "lead"]],
    ["Why should we hire you?", ["skill", "project", "value", "contribute", "learn", "team"]]
];

const TIPS = {
    technical: "Define the concept first, then explain how it works, then give a real example from your own work.",
    project: "Cover: what it does, your role, the tech you chose and why, one hard problem and how you solved it.",
    gap: "Be honest. Show how you would learn it fast and connect it to something you already know.",
    behavioral: "Use STAR: Situation, Task, Action, Result. Say what YOU did and finish with a measurable result.",
    hr: "Keep it genuine and specific to this company and role. Aim for 45 to 90 seconds."
};

const LEVEL_LABELS = { fresher: "Fresher (0-1 yrs)", junior: "Junior (1-3 yrs)", mid: "Mid-level (3-6 yrs)", senior: "Senior (6+ yrs)" };

const shuffle = (arr) => {
    const a = [...arr];

    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [a[i], a[j]] = [a[j], a[i]];
    }

    return a;
};

const fill = (text, job) =>
    text.replace("{company}", job.company || "this company").replace("{role}", job.role || "this role");

// fresher unless the job states otherwise
const deriveLevel = (job) => {
    const years = job.experience?.minYears;

    if (typeof years === "number") {
        if (years < 1) return "fresher";
        if (years < 3) return "junior";
        if (years < 6) return "mid";

        return "senior";
    }

    if (/\b(senior|lead|principal|staff|architect)\b/i.test(job.role || "")) return "senior";

    return "fresher";
};

// First line under a "Projects" heading in the resume
const extractProject = (text = "") => {
    const heading = text.match(/(?:^|\n)\s*projects?\s*:?\s*\n+\s*[-•*]?\s*([^\n]{15,140})/i)
        || text.match(/\bprojects?\s*[:\-]\s*([^\n]{15,140})/i);

    return heading ? heading[1].replace(/\s+/g, " ").trim().replace(/[.;,]$/, "") : null;
};

const buildQuestions = ({ job, resume, round, level, count = 6 }) => {
    const resumeSkills = new Set(resume?.skills || []);
    const jobSkills = job.skills || [];

    const shared = jobSkills.filter((s) => resumeSkills.has(s));
    const gaps = jobSkills.filter((s) => !resumeSkills.has(s));
    const extra = [...resumeSkills].filter((s) => !jobSkills.includes(s));

    const project = extractProject(resume?.text);
    const asQuestion = (skill, [text, keywords]) => ({ type: "technical", topic: skill, text, keywords });
    const generic = (skill) => ({
        type: "technical", topic: skill,
        text: `Your resume lists ${skill}. Describe a project where you used it and what problem it solved.`,
        keywords: [skill.toLowerCase(), "project", "problem", "used", "result"]
    });

    // Priority order, so even a short session covers the most relevant things first:
    // 1 resume project, 2 one question per skill you share with the job,
    // 3 skill gaps, 4 level-specific, 5 everything else
    const projectQ = project ? [{
        type: "project", topic: "Your project",
        text: `Your resume mentions "${project}". Walk me through it: your role, the tech you chose and why, and the hardest problem you solved.`,
        keywords: ["role", "built", "tech", "problem", "solved", "challenge", "result"]
    }] : [];

    const sharedFirst = shared.map((skill) => (BANK[skill] ? asQuestion(skill, BANK[skill][0]) : generic(skill)));

    const gapQs = gaps.slice(0, 2).map((skill) => ({
        type: "gap", topic: skill,
        text: `This role asks for ${skill}, which isn't on your resume. How would you get up to speed quickly?`,
        keywords: ["learn", "practice", "project", "documentation", "similar", "experience", skill.toLowerCase()]
    }));

    const levelQs = [];

    if (level === "mid" || level === "senior") {
        levelQs.push({
            type: "technical", topic: "Design & trade-offs",
            text: `For a ${job.role || "this"} role, describe a technical decision you made where you had to weigh trade-offs. What did you choose and why?`,
            keywords: ["trade-off", "decision", "alternative", "because", "scale", "impact"]
        });
    }

    if (level === "senior") {
        levelQs.push({
            type: "technical", topic: "Leadership",
            text: "How do you mentor teammates and keep code quality high on a team?",
            keywords: ["review", "mentor", "standard", "test", "feedback", "team"]
        });
    }

    const rest = [];

    shared.forEach((skill) => (BANK[skill] || []).slice(1).forEach((c) => rest.push(asQuestion(skill, c))));
    [...gaps, ...extra].forEach((skill) => (BANK[skill] || []).forEach((c) => rest.push(asQuestion(skill, c))));

    const technical = [...projectQ, ...sharedFirst, ...gapQs, ...levelQs, ...rest];

    const behavioral = shuffle(BEHAVIORAL).map((text) => ({
        type: "behavioral", topic: "Behavioral", text, keywords: ["situation", "task", "action", "result"]
    }));

    const hr = HR.map(([text, keywords], i) => ({
        type: "hr", topic: "HR", text: fill(text, job), keywords, order: i
    }));
    // "Tell me about yourself" first, the rest shuffled
    const hrOrdered = [hr[0], ...shuffle(hr.slice(1))];

    let picked;

    if (round === "behavioral") picked = behavioral;
    else if (round === "hr") picked = hrOrdered;
    else if (round === "technical") picked = technical;
    else {
        const t = Math.ceil(count * 0.5);
        const b = Math.floor(count * 0.25);
        const h = count - t - b;

        picked = [...technical.slice(0, t), ...behavioral.slice(0, b), ...hrOrdered.slice(0, h)];
    }

    // Topped up from other pools if the preferred pool is too small
    if (picked.length < count) {
        const have = new Set(picked.map((q) => q.text));

        picked = [...picked, ...[...technical, ...behavioral, ...hrOrdered].filter((q) => !have.has(q.text))];
    }

    return picked.slice(0, count).map(({ order, ...q }) => ({ ...q, tip: TIPS[q.type] }));
};

// ---------------- quick-check evaluator ----------------

const words = (s) => (s.match(/\S+/g) || []).length;

const STAR = {
    Situation: /\b(when|situation|context|project|team|during|at the time|internship|college)\b/i,
    Task: /\b(my role|responsible|goal|task|needed to|had to|objective|assigned)\b/i,
    Action: /\b(i (decided|implemented|built|led|created|organi[sz]ed|worked|designed|wrote|fixed|asked|started|set up|proposed|took))\b/i,
    Result: /\b(result|outcome|as a result|improved|reduced|increased|achieved|delivered|learned|saved|finished)\b|\d+\s?%/i
};

const TARGET_WORDS = { technical: 60, project: 80, gap: 50, behavioral: 100, hr: 55 };

const evaluateQuick = ({ question, answer }) => {
    const text = String(answer || "").trim();
    const lower = text.toLowerCase();
    const wc = words(text);
    const type = question.type;
    const target = TARGET_WORDS[type] || 60;

    const strengths = [];
    const improvements = [];
    let idealPoints = [];

    if (wc < 8) {
        return {
            score: Math.min(10, wc * 2),
            summary: "Your answer is too short to assess.",
            strengths: [],
            improvements: [`Write a full answer, aim for about ${target} words.`, "Explain your reasoning, not just the conclusion."],
            idealPoints: type === "behavioral" || type === "hr" ? [] : (question.keywords || []).slice(0, 5),
            method: "quick-check"
        };
    }

    const lengthScore = Math.min(1, wc / target);
    const hasNumbers = /\d/.test(text);
    const hasExample = /(for example|for instance|e\.g\.|such as|in my project|i used|i built|i worked)/i.test(text);
    const sentences = (text.match(/[.!?]+/g) || []).length;
    const structure = sentences >= 3 ? 1 : sentences === 2 ? 0.6 : 0.3;

    let score;

    if (type === "behavioral") {
        const parts = Object.entries(STAR).map(([name, re]) => [name, re.test(text)]);
        const starScore = parts.filter(([, ok]) => ok).length / 4;
        const ownership = (lower.match(/\bi\b/g) || []).length >= 3 ? 1 : 0.4;

        score = 60 * starScore + 20 * lengthScore + 10 * ownership + 10 * (hasNumbers ? 1 : 0.3);

        const have = parts.filter(([, ok]) => ok).map(([n]) => n);
        const missing = parts.filter(([, ok]) => !ok).map(([n]) => n);

        if (have.length) strengths.push(`Your answer covers: ${have.join(", ")}.`);
        if (missing.includes("Result")) improvements.push("Add a clear Result. Say what changed, ideally with a number.");
        if (missing.includes("Action")) improvements.push("Describe what YOU did, step by step (\"I decided...\", \"I built...\").");
        if (missing.includes("Situation")) improvements.push("Start with the Situation: where, when and who was involved.");
        if (missing.includes("Task")) improvements.push("State your Task: what you were responsible for.");
        if (ownership < 1) improvements.push("Use \"I\" more, so the interviewer hears your own contribution, not just the team's.");

        idealPoints = ["Situation", "Task", "Action", "Result"];
    } else {
        const keywords = question.keywords || [];
        const hits = keywords.filter((k) => lower.includes(k.toLowerCase()));
        const missed = keywords.filter((k) => !lower.includes(k.toLowerCase()));
        const coverage = keywords.length ? hits.length / keywords.length : 0.5;
        const weight = type === "hr" ? 40 : 55;

        score = weight * coverage + (95 - weight - 20) * lengthScore * 0.9 + 15 * structure + 5 * (hasExample ? 1 : 0) + 5 * (hasNumbers ? 1 : 0);
        score = Math.min(score, 100);

        if (hits.length) strengths.push(`You touched on: ${hits.slice(0, 5).join(", ")}.`);
        if (missed.length && coverage < 0.8) improvements.push(`Consider covering: ${missed.slice(0, 4).join(", ")}.`);

        idealPoints = keywords.slice(0, 6);
    }

    if (lengthScore >= 0.9) strengths.push("Good level of detail.");
    else improvements.push(`Add more detail. Strong answers here are around ${target}+ words (yours: ${wc}).`);

    if (hasExample) strengths.push("You backed it up with a concrete example.");
    else if (type !== "hr") improvements.push("Add a concrete example from a project or internship.");

    if (structure < 0.6 && wc >= 30) improvements.push("Break your answer into clear sentences: point, explanation, example.");

    score = Math.round(Math.max(5, Math.min(100, score)));

    const summary =
        score >= 80 ? "Strong answer. Clear and well supported." :
        score >= 60 ? "Good start. A few improvements will make it stand out." :
        score >= 40 ? "Decent attempt, but it needs more depth and structure." :
        "This needs more work. Follow the suggestions below and try again.";

    return { score, summary, strengths: strengths.slice(0, 4), improvements: improvements.slice(0, 4), idealPoints, method: "quick-check" };
};

module.exports = { buildQuestions, evaluateQuick, deriveLevel, extractProject, LEVEL_LABELS, TIPS };
