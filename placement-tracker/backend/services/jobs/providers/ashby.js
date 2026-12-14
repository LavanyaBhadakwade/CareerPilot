const { getJson } = require("../httpClient");
const { ProviderError } = require("../errors");
const {
    htmlToText, detectWorkplace, normalizeEmploymentType,
    normalizePeriod, buildSalary, finalizeJob
} = require("../normalizer");

const url = (token) =>
    `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}?includeCompensation=true`;

// Ashby lists several compensation components (salary, equity, bonus).
// Only the base Salary component is used, never equity or bonus.
const pickSalary = (compensation) => {
    const salary = (compensation?.summaryComponents || []).find(
        (c) => String(c.compensationType).toLowerCase() === "salary" &&
            (c.minValue || c.maxValue)
    );

    if (!salary) return null;

    return buildSalary({
        min: salary.minValue,
        max: salary.maxValue,
        currency: salary.currencyCode,
        period: normalizePeriod(salary.interval),    // e.g. "1 YEAR"
        text: compensation.compensationTierSummary
    });
};

const normalize = (job, { token, companyName }) => {
    const location = job.location || "";

    return finalizeJob({
        source: "ashby",
        externalId: job.id,
        boardKey: `ashby:${token}`,
        company: companyName,
        role: job.title,
        location,
        description: job.descriptionPlain || htmlToText(job.descriptionHtml),
        department: job.department || job.team,
        employmentType: normalizeEmploymentType(job.employmentType, job.title),
        workplaceType: detectWorkplace({
            explicit: job.workplaceType, isRemote: job.isRemote, location, title: job.title
        }),
        salary: pickSalary(job.compensation),
        postedAt: job.publishedAt,
        applyUrl: job.applyUrl || job.jobUrl
    });
};

const fetchBoard = async ({ token, companyName }) => {
    const data = await getJson(url(token), { provider: "ashby", timeoutMs: 45000 });

    if (!data || !Array.isArray(data.jobs)) {
        throw new ProviderError("ashby", "bad_response", "Ashby returned an unexpected response");
    }

    return data.jobs
        .filter((j) => j && j.id && j.isListed !== false)
        .map((j) => normalize(j, { token, companyName }));
};

module.exports = { fetchBoard, normalize };
