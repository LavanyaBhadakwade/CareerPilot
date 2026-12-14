// Tiny in-memory limiter (per user). Protects the external APIs and your Adzuna
// quota from rapid repeated clicks. Resets when the server restarts.
const createRateLimiter = ({ windowMs, max, message }) => {
    const hits = new Map();

    return (req, res, next) => {
        const key = String(req.userId || req.ip);
        const now = Date.now();
        const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);

        if (recent.length >= max) {
            const retryAfter = Math.ceil((windowMs - (now - recent[0])) / 1000);

            res.set("Retry-After", String(retryAfter));

            return res.status(429).json({
                message: message || `Too many requests. Try again in ${retryAfter}s`
            });
        }

        recent.push(now);
        hits.set(key, recent);

        next();
    };
};

module.exports = { createRateLimiter };
