const { getJson } = require("../httpClient");
const { ProviderError } = require("../errors");
const {
    htmlToText, detectWorkplace, normalizeEmploymentType,
    normalizePeriod, buildSalary, finalizeJob
} = require("../normalizer");

const HOSTS = { global: "api.lever.co", eu: "api.eu.lever.co" };

const url = (host, token) =>
    `https://${host}/v0/postings/${encodeURIComponent(token)}?mode=json`;

const buildDescription = (post) => {
    const parts = [post.descriptionPlain || htmlToText(post.description)];

    for (const list of post.lists || []) {
        parts.push(`${list.text || ""}\n${htmlToText(list.content)}`.trim());
    }

    parts.push(post.additionalPlain || htmlToText(post.additional));

    return parts.filter(Boolean).join("\n\n");
};

const normalize = (post, { token, companyName }) => {
    const location = post.categories?.location || post.categories?.allLocations?.[0] || "";
    const range = post.salaryRange;

    return finalizeJob({
        source: "lever",
        externalId: post.id,
        boardKey: `lever:${token}`,
        company: companyName,
        role: post.text,
        location,
        description: buildDescription(post),
        department: post.categories?.team || post.categories?.department,
        employmentType: normalizeEmploymentType(post.categories?.commitment, post.text),
        workplaceType: detectWorkplace({
            explicit: post.workplaceType, location, title: post.text
        }),
        salary: range
            ? buildSalary({
                min: range.min,
                max: range.max,
                currency: range.currency,
                period: normalizePeriod(range.interval),
                text: post.salaryDescriptionPlain
            })
            : null,
        postedAt: post.createdAt,       // epoch milliseconds
        applyUrl: post.applyUrl || post.hostedUrl
    });
};

// Tries the global host first, then the EU host (a board only exists on one of them).
// Returns { jobs, region } so the caller can remember where the board lives.
const fetchBoard = async ({ token, companyName, region }) => {
    const order = region === "eu" ? ["eu", "global"] : ["global", "eu"];
    let lastError;

    for (const key of order) {
        try {
            const data = await getJson(url(HOSTS[key], token), { provider: "lever" });

            if (!Array.isArray(data)) {
                throw new ProviderError("lever", "bad_response", "Lever returned an unexpected response");
            }

            return {
                region: key,
                jobs: data.filter((p) => p && p.id).map((p) => normalize(p, { token, companyName }))
            };
        } catch (error) {
            lastError = error;

            if (!(error instanceof ProviderError) || error.kind !== "not_found") {
                throw error;
            }
        }
    }

    throw lastError;
};

module.exports = { fetchBoard, normalize };
