const { ProviderError } = require("./errors");

// Minimum gap between two calls to the same provider (ms). Lever asks for a
// 1 second crawl delay in its robots.txt; the others are kept polite too.
const MIN_INTERVAL = {
    adzuna: 400,
    greenhouse: 250,
    lever: 1000,
    ashby: 250
};

const lastCall = new Map();
const queues = new Map();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Serialises calls per provider and spaces them out.
const throttle = (provider) => {
    const gap = MIN_INTERVAL[provider] || 250;
    const previous = queues.get(provider) || Promise.resolve();

    const turn = previous.then(async () => {
        const wait = (lastCall.get(provider) || 0) + gap - Date.now();

        if (wait > 0) {
            await sleep(wait);
        }

        lastCall.set(provider, Date.now());
    });

    queues.set(provider, turn.catch(() => {}));

    return turn;
};

// Never let API keys end up in error messages or logs
const redact = (text) =>
    String(text).replace(/(app_key|app_id|key|token)=[^&\s]+/gi, "$1=***");

const getJson = async (url, {
    provider,
    headers = {},
    timeoutMs = 20000,
    retries = 2
} = {}) => {
    let attempt = 0;

    while (true) {
        attempt += 1;
        await throttle(provider);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const response = await fetch(url, {
                signal: controller.signal,
                headers: {
                    Accept: "application/json",
                    "User-Agent": "PlacementTracker/1.0 (job search tool)",
                    ...headers
                }
            });

            if (response.ok) {
                try {
                    return await response.json();
                } catch {
                    throw new ProviderError(
                        provider, "bad_response",
                        `${provider} returned a response that was not valid JSON`
                    );
                }
            }

            const status = response.status;

            if (status === 404) {
                throw new ProviderError(provider, "not_found", `${provider}: not found (404)`, 404);
            }

            if (status === 401 || status === 403) {
                throw new ProviderError(
                    provider, "auth",
                    `${provider} rejected the credentials (${status}). Check your API keys`,
                    status
                );
            }

            if (status === 429 || status >= 500) {
                const retryAfter = Number(response.headers.get("retry-after"));
                const delay = Number.isFinite(retryAfter) && retryAfter > 0
                    ? Math.min(retryAfter * 1000, 10000)
                    : 1000 * 2 ** (attempt - 1);

                if (attempt <= retries) {
                    await sleep(delay);
                    continue;
                }

                throw new ProviderError(
                    provider,
                    status === 429 ? "rate_limited" : "server",
                    status === 429
                        ? `${provider} rate limit reached. Try again in a few minutes`
                        : `${provider} is having problems (${status}). Try again later`,
                    status
                );
            }

            throw new ProviderError(
                provider, "bad_request",
                `${provider} rejected the request (${status})`, status
            );
        } catch (error) {
            if (error instanceof ProviderError) {
                throw error;
            }

            const timedOut = error.name === "AbortError";

            if (attempt <= retries) {
                await sleep(1000 * 2 ** (attempt - 1));
                continue;
            }

            throw new ProviderError(
                provider,
                timedOut ? "timeout" : "network",
                timedOut
                    ? `${provider} took too long to respond`
                    : `Could not reach ${provider}: ${redact(error.cause?.code || error.message)}`
            );
        } finally {
            clearTimeout(timer);
        }
    }
};

module.exports = { getJson, redact };
