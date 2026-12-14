const { getJson } = require("../httpClient");
const { ProviderError } = require("../errors");
const {
    htmlToText, cleanLine, normalizeEmploymentType,
    detectWorkplace, buildSalary, finalizeJob
} = require("../normalizer");

const BASE_URL = "https://api.adzuna.com/v1/api/jobs";

// Countries Adzuna serves, with the currency of that country's salaries.
// Adzuna's response has no currency field, so it is taken from the country.
const COUNTRIES = {
    in: { name: "India", currency: "INR" },
    gb: { name: "United Kingdom", currency: "GBP" },
    us: { name: "United States", currency: "USD" },
    au: { name: "Australia", currency: "AUD" },
    ca: { name: "Canada", currency: "CAD" },
    de: { name: "Germany", currency: "EUR" },
    fr: { name: "France", currency: "EUR" },
    nl: { name: "Netherlands", currency: "EUR" },
    es: { name: "Spain", currency: "EUR" },
    it: { name: "Italy", currency: "EUR" },
    at: { name: "Austria", currency: "EUR" },
    be: { name: "Belgium", currency: "EUR" },
    br: { name: "Brazil", currency: "BRL" },
    ch: { name: "Switzerland", currency: "CHF" },
    mx: { name: "Mexico", currency: "MXN" },
    nz: { name: "New Zealand", currency: "NZD" },
    pl: { name: "Poland", currency: "PLN" },
    sg: { name: "Singapore", currency: "SGD" },
    za: { name: "South Africa", currency: "ZAR" }
};

const isConfigured = () =>
    Boolean(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);

const normalize = (item, country) => {
    const title = cleanLine(item.title);
    const location = item.location?.display_name || "";

    // Adzuna marks salaries it estimated itself with salary_is_predicted
    const predicted = [true, 1, "1", "true"].includes(item.salary_is_predicted);

    const contractType = String(item.contract_type || "").toLowerCase();

    return finalizeJob({
        source: "adzuna",
        externalId: item.id,
        boardKey: `adzuna:${country}`,
        company: item.company?.display_name,
        role: title,
        location,
        // Adzuna only returns a short snippet of the description
        description: htmlToText(item.description),
        descriptionTruncated: true,
        department: item.category?.label,
        employmentType: normalizeEmploymentType(
            contractType === "contract" ? "contract" : item.contract_time,
            title
        ),
        workplaceType: detectWorkplace({ location, title }),
        // Adzuna salaries are annual
        salary: buildSalary({
            min: item.salary_min,
            max: item.salary_max,
            currency: COUNTRIES[country].currency,
            period: "yearly",
            isEstimated: predicted
        }),
        postedAt: item.created,
        applyUrl: item.redirect_url
    });
};

const search = async ({
    what,
    where,
    country = process.env.ADZUNA_COUNTRY || "in",
    page = 1,
    resultsPerPage = 30,
    maxDaysOld,
    salaryMin,
    fullTime,
    sortBy
} = {}) => {
    if (!isConfigured()) {
        throw new ProviderError(
            "adzuna", "not_configured",
            "Adzuna is not configured. Add ADZUNA_APP_ID and ADZUNA_APP_KEY to the backend .env"
        );
    }

    if (!COUNTRIES[country]) {
        throw new ProviderError("adzuna", "bad_request", `Unsupported country "${country}"`);
    }

    const params = new URLSearchParams({
        app_id: process.env.ADZUNA_APP_ID,
        app_key: process.env.ADZUNA_APP_KEY,
        results_per_page: String(resultsPerPage)
    });

    if (what) params.set("what", what);
    if (where) params.set("where", where);
    if (maxDaysOld) params.set("max_days_old", String(maxDaysOld));
    if (salaryMin) params.set("salary_min", String(salaryMin));
    if (fullTime) params.set("full_time", "1");
    if (sortBy) params.set("sort_by", sortBy);

    const data = await getJson(`${BASE_URL}/${country}/search/${page}?${params}`, {
        provider: "adzuna"
    });

    if (!data || !Array.isArray(data.results)) {
        throw new ProviderError("adzuna", "bad_response", "Adzuna returned an unexpected response");
    }

    return {
        total: data.count ?? data.results.length,
        jobs: data.results.filter((r) => r && r.id).map((r) => normalize(r, country))
    };
};

module.exports = { search, isConfigured, COUNTRIES, normalize };
