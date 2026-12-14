// kind: not_found | auth | rate_limited | timeout | network | server | bad_request | bad_response | not_configured
class ProviderError extends Error {
    constructor(provider, kind, message, status) {
        super(message);
        this.name = "ProviderError";
        this.provider = provider;
        this.kind = kind;
        this.status = status;
    }
}

module.exports = { ProviderError };
