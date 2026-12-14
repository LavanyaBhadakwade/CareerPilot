// Starting points for the "Follow a company" box. These are real public boards
// that appeared in the providers' documentation and public examples, but
// companies do change applicant-tracking systems, so every board is checked
// live when the user adds it, and a stale suggestion simply fails with a message.
module.exports = {
    suggestions: [
        { provider: "greenhouse", token: "stripe", name: "Stripe" },
        { provider: "greenhouse", token: "airbnb", name: "Airbnb" },
        { provider: "greenhouse", token: "reddit", name: "Reddit" },
        { provider: "greenhouse", token: "figma", name: "Figma" },
        { provider: "greenhouse", token: "duolingo", name: "Duolingo" },
        { provider: "greenhouse", token: "anthropic", name: "Anthropic" },
        { provider: "lever", token: "spotify", name: "Spotify" },
        { provider: "lever", token: "palantir", name: "Palantir" },
        { provider: "ashby", token: "ramp", name: "Ramp" },
        { provider: "ashby", token: "notion", name: "Notion" },
        { provider: "ashby", token: "linear", name: "Linear" },
        { provider: "ashby", token: "openai", name: "OpenAI" }
    ]
};
