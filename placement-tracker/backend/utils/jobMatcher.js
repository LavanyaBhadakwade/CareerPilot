const { extractSkills, roleFamiliesForTitle } = require("./skillExtractor");

// Score one job (0-100) against a resume profile { skills, roles }.
const scoreJob = (job, resume) => {
    const resumeSkills = new Set(resume.skills);
    const resumeRoles = new Set(resume.roles);

    // Skills the job asks for: explicit list + anything found in title/description
    const jobText = `${job.role || ""} ${job.description || ""}`;
    const jobSkills = [...new Set([...(job.skills || []), ...extractSkills(jobText)])];

    const matchedSkills = jobSkills.filter((s) => resumeSkills.has(s));
    const missingSkills = jobSkills.filter((s) => !resumeSkills.has(s));

    // Does the job's title belong to a role family the resume fits?
    const jobFamilies = roleFamiliesForTitle(job.role);
    const familyMatch = jobFamilies.some((f) => resumeRoles.has(f));

    let score = 0;

    if (jobSkills.length > 0) {
        // Skills carry most of the weight, role fit is a bonus
        score = 75 * (matchedSkills.length / jobSkills.length) + (familyMatch ? 25 : 0);
    } else if (familyMatch) {
        // Title-only job (e.g. "Software Engineer") with no skill details
        score = 55;
    }

    return {
        score: Math.round(score),
        matchedSkills,
        missingSkills,
        roleFit: familyMatch
    };
};

const matchJobs = (jobs, resume) =>
    jobs
        .map((job) => ({ job, ...scoreJob(job, resume) }))
        .sort((a, b) => b.score - a.score);

module.exports = { scoreJob, matchJobs };
