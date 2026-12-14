const adzuna = require("./adzuna");
const greenhouse = require("./greenhouse");
const lever = require("./lever");
const ashby = require("./ashby");
const { ProviderError } = require("../errors");

const BOARD_PROVIDERS = { greenhouse, lever, ashby };

// Board slugs end up inside URLs, so only plain slugs are accepted
const TOKEN_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/;

const HOSTS = {
    "boards.greenhouse.io": "greenhouse",
    "job-boards.greenhouse.io": "greenhouse",
    "jobs.lever.co": "lever",
    "jobs.eu.lever.co": "lever",
    "jobs.ashbyhq.com": "ashby"
};

// Accepts a slug ("stripe") or a pasted careers URL
// ("https://boards.greenhouse.io/stripe") and returns { provider, token }.
const parseBoardInput = (providerInput, rawInput) => {
    let provider = providerInput;
    let token = String(rawInput || "").trim();

    if (/^https?:\/\//i.test(token)) {
        let parsed;

        try {
            parsed = new URL(token);
        } catch {
            throw new ProviderError(provider, "bad_request", "That is not a valid URL");
        }

        const detected = HOSTS[parsed.hostname.toLowerCase()];

        if (!detected) {
            throw new ProviderError(
                provider, "bad_request",
                "Unsupported careers URL. Use a Greenhouse, Lever or Ashby board link"
            );
        }

        provider = detected;
        token = parsed.pathname.split("/").filter(Boolean)[0] || "";
    }

    if (!BOARD_PROVIDERS[provider]) {
        throw new ProviderError(provider, "bad_request", "Provider must be greenhouse, lever or ashby");
    }

    if (!TOKEN_PATTERN.test(token)) {
        throw new ProviderError(provider, "bad_request", "Invalid company board name");
    }

    // Greenhouse and Lever slugs are lowercase; normalising stops "Anthropic"
    // and "anthropic" being followed as two different companies
    if (provider === "greenhouse" || provider === "lever") {
        token = token.toLowerCase();
    }

    return { provider, token };
};

module.exports = { adzuna, BOARD_PROVIDERS, parseBoardInput };
