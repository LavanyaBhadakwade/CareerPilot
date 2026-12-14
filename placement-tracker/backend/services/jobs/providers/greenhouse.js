const { getJson } = require("../httpClient");
const { ProviderError } = require("../errors");
const {
    htmlToText, detectWorkplace, normalizeEmploymentType, buildSalary, finalizeJob
} = require("../normalizer");

// content=true adds descriptions/departments/offices; pay_transparency=true adds pay ranges
const url = (token) =>
    `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true&pay_transparency=true`;

const normalize = (job, { token, companyName }) => {
    const location = job.location?.name || "";

    // pay_input_ranges amounts are in cents. The API gives no pay period.
    const range = Array.isArray(job.pay_input_ranges) ? job.pay_input_ranges[0] : null;

    return finalizeJob({
        source: "greenhouse",
        externalId: job.id,
        boardKey: `greenhouse:${token}`,
        company: job.company_name || companyName,
        role: job.title,
        location,
        description: htmlToText(job.content),
        department: job.departments?.[0]?.name,
        // Greenhouse has no employment/workplace fields; only the title/location text is used
        employmentType: normalizeEmploymentType(null, job.title),
        workplaceType: detectWorkplace({ location, title: job.title }),
        salary: range
            ? buildSalary({
                min: range.min_cents / 100,
                max: range.max_cents / 100,
                currency: range.currency_type,
                period: null,
                text: range.title
            })
            : null,
        // first_published is the real publish date; updated_at changes constantly
        postedAt: job.first_published,
        deadline: job.application_deadline,
        applyUrl: job.absolute_url
    });
};

const fetchBoard = async ({ token, companyName }) => {
    const data = await getJson(url(token), { provider: "greenhouse", timeoutMs: 45000 });

    if (!data || !Array.isArray(data.jobs)) {
        throw new ProviderError("greenhouse", "bad_response", "Greenhouse returned an unexpected response");
    }

    return data.jobs.filter((j) => j && j.id).map((j) => normalize(j, { token, companyName }));
};

module.exports = { fetchBoard, normalize };
