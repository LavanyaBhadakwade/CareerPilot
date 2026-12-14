// Dictionary based skill / role extraction. Works offline with no API key.
// Each entry: canonical name -> list of aliases that may appear in text.

const SKILLS = {
    // Languages
    "JavaScript": ["javascript", "js", "es6"],
    "TypeScript": ["typescript"],
    "Python": ["python"],
    "Java": ["java"],
    "C++": ["c++"],
    "C#": ["c#"],
    "C": ["c programming", "c language"],
    "Go": ["golang"],
    "Rust": ["rust"],
    "PHP": ["php"],
    "Ruby": ["ruby"],
    "Kotlin": ["kotlin"],
    "Swift": ["swift"],
    "R": ["r programming"],
    "SQL": ["sql"],
    "HTML": ["html", "html5"],
    "CSS": ["css", "css3"],

    // Frontend
    "React": ["react", "reactjs", "react.js"],
    "Angular": ["angular", "angularjs"],
    "Vue": ["vue", "vuejs", "vue.js"],
    "Next.js": ["next.js", "nextjs"],
    "Redux": ["redux"],
    "Tailwind CSS": ["tailwind", "tailwindcss"],
    "Bootstrap": ["bootstrap"],
    "Sass": ["sass", "scss"],

    // Backend
    "Node.js": ["node.js", "nodejs", "node js"],
    "Express": ["express", "express.js", "expressjs"],
    "Django": ["django"],
    "Flask": ["flask"],
    "FastAPI": ["fastapi"],
    "Spring Boot": ["spring boot", "springboot", "spring"],
    ".NET": [".net", "dotnet", "asp.net"],
    "REST API": ["rest api", "restful", "rest apis", "restful api"],
    "GraphQL": ["graphql"],
    "Microservices": ["microservices"],

    // Databases
    "MongoDB": ["mongodb", "mongo"],
    "MySQL": ["mysql"],
    "PostgreSQL": ["postgresql", "postgres"],
    "Redis": ["redis"],
    "Firebase": ["firebase"],
    "Oracle": ["oracle"],

    // DevOps / cloud
    "AWS": ["aws", "amazon web services"],
    "Azure": ["azure"],
    "GCP": ["gcp", "google cloud"],
    "Docker": ["docker"],
    "Kubernetes": ["kubernetes", "k8s"],
    "CI/CD": ["ci/cd", "cicd", "jenkins", "github actions"],
    "Git": ["git", "github", "gitlab"],
    "Linux": ["linux", "unix"],
    "Terraform": ["terraform"],

    // Data / ML
    "Machine Learning": ["machine learning", "ml"],
    "Deep Learning": ["deep learning"],
    "NLP": ["nlp", "natural language processing"],
    "Computer Vision": ["computer vision", "opencv"],
    "TensorFlow": ["tensorflow"],
    "PyTorch": ["pytorch"],
    "Scikit-learn": ["scikit-learn", "sklearn"],
    "Pandas": ["pandas"],
    "NumPy": ["numpy"],
    "Data Analysis": ["data analysis", "data analytics"],
    "Power BI": ["power bi", "powerbi"],
    "Tableau": ["tableau"],
    "Excel": ["excel", "ms excel"],
    "Spark": ["apache spark", "pyspark"],

    // Mobile
    "Android": ["android"],
    "iOS": ["ios"],
    "Flutter": ["flutter"],
    "React Native": ["react native"],

    // CS fundamentals
    "Data Structures": ["data structures", "dsa"],
    "Algorithms": ["algorithms"],
    "OOP": ["oop", "oops", "object oriented", "object-oriented"],
    "System Design": ["system design"],
    "DBMS": ["dbms"],
    "Operating Systems": ["operating systems"],
    "Computer Networks": ["computer networks"],

    // Testing / process
    "Testing": ["unit testing", "jest", "selenium", "junit", "pytest", "mocha"],
    "Agile": ["agile", "scrum"],
    "Figma": ["figma"],
    "UI/UX": ["ui/ux", "ux design", "ui design"]
};

// Role families: title patterns and the skills that signal them.
const ROLE_FAMILIES = {
    "Frontend": {
        titles: ["frontend", "front-end", "front end", "ui developer", "web developer"],
        skills: ["React", "Angular", "Vue", "HTML", "CSS", "JavaScript", "TypeScript", "Next.js", "Redux", "Tailwind CSS"]
    },
    "Backend": {
        titles: ["backend", "back-end", "back end", "api developer"],
        skills: ["Node.js", "Express", "Django", "Flask", "FastAPI", "Spring Boot", ".NET", "REST API", "MongoDB", "PostgreSQL", "MySQL", "Java"]
    },
    "Full Stack": {
        titles: ["full stack", "full-stack", "fullstack", "mern", "mean"],
        skills: ["React", "Node.js", "Express", "MongoDB", "JavaScript", "REST API"]
    },
    "Data": {
        titles: ["data analyst", "data scientist", "data engineer", "business analyst", "analytics"],
        skills: ["Python", "SQL", "Pandas", "NumPy", "Power BI", "Tableau", "Excel", "Data Analysis", "Spark"]
    },
    "Machine Learning": {
        titles: ["machine learning", "ml engineer", "ai engineer", "ai/ml", "deep learning"],
        skills: ["Machine Learning", "Deep Learning", "TensorFlow", "PyTorch", "Scikit-learn", "NLP", "Computer Vision"]
    },
    "DevOps": {
        titles: ["devops", "sre", "site reliability", "cloud engineer", "platform engineer"],
        skills: ["Docker", "Kubernetes", "AWS", "Azure", "GCP", "CI/CD", "Linux", "Terraform"]
    },
    "Mobile": {
        titles: ["android", "ios", "mobile developer", "flutter", "react native"],
        skills: ["Android", "iOS", "Flutter", "React Native", "Kotlin", "Swift"]
    },
    "QA": {
        titles: ["qa", "quality assurance", "test engineer", "sdet", "automation tester"],
        skills: ["Testing", "Selenium", "Agile"]
    },
    "Design": {
        titles: ["ui/ux", "ux designer", "ui designer", "product designer"],
        skills: ["Figma", "UI/UX"]
    },
    // Generic bucket: "Software Engineer", "SDE", "Developer", ...
    "Software": {
        titles: ["software engineer", "software developer", "sde", "developer", "programmer", "engineer trainee", "associate engineer", "graduate engineer", "technology analyst", "system engineer"],
        skills: ["Java", "Python", "C++", "C#", "JavaScript", "Data Structures", "Algorithms", "OOP", "SQL"]
    }
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Boundary that treats + # . as part of a token, so "java" does not match "javascript",
// "c++" / ".net" / "node.js" are matched whole, and the "js" in "Node.js" or "React.js"
// is not mistaken for JavaScript.
const buildRegex = (alias) =>
    new RegExp(`(?<![A-Za-z0-9+#.])${escapeRegex(alias)}(?![A-Za-z0-9+#])`, "i");

// Pre-compile once
const SKILL_MATCHERS = Object.entries(SKILLS).map(([name, aliases]) => ({
    name,
    regexes: aliases.map(buildRegex)
}));

const extractSkills = (text = "") => {
    // Strip trailing dots so "...React." still matches "react"
    const clean = String(text).replace(/\s+/g, " ");
    const found = [];

    for (const { name, regexes } of SKILL_MATCHERS) {
        if (regexes.some((re) => re.test(clean))) {
            found.push(name);
        }
    }

    return found;
};

const extractRoles = (text = "", skills = []) => {
    const lower = String(text).toLowerCase();
    const skillSet = new Set(skills);
    const roles = [];

    for (const [family, def] of Object.entries(ROLE_FAMILIES)) {
        const titleHit = def.titles.some((t) => buildRegex(t).test(lower));
        const skillHits = def.skills.filter((s) => skillSet.has(s)).length;

        // A family counts if the resume names the title, or shows enough of its skills
        const needed = family === "Software" ? 2 : 3;

        if (titleHit || skillHits >= needed) {
            roles.push(family);
        }
    }

    return roles;
};

// Which role families does a job title belong to?
const roleFamiliesForTitle = (title = "") => {
    const lower = String(title).toLowerCase();

    const families = Object.entries(ROLE_FAMILIES)
        .filter(([, def]) => def.titles.some((t) => buildRegex(t).test(lower)))
        .map(([family]) => family);

    // "Frontend Developer" is a Frontend job, not a generic Software one:
    // the generic bucket only applies when nothing more specific matched
    const specific = families.filter((f) => f !== "Software");

    return specific.length > 0 ? specific : families;
};

module.exports = {
    extractSkills,
    extractRoles,
    roleFamiliesForTitle
};
