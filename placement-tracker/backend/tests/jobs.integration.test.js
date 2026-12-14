// Integration test for the real-world jobs feature. Needs a MongoDB-compatible server on 127.0.0.1:27017
// (uses/drops a database named "jobs_test"). Provider HTTP calls are stubbed with payloads shaped
// like the providers' documented responses. Run: node tests/jobs.integration.test.js
process.env.JWT_SECRET = "testsecret";
delete process.env.ADZUNA_APP_ID; delete process.env.ADZUNA_APP_KEY;
const mongoose = require("mongoose"), express = require("express"), jwt = require("jsonwebtoken");

let pass = 0, fail = 0;
const ok = (cond, label, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${label}${!cond && extra ? "  -> " + extra : ""}`); };

// ---------- fixtures shaped like the providers' documented responses ----------
const GH = { jobs: [
  { id: 4001, title: "Software Engineer, Backend", updated_at: "2026-12-01T10:00:00-05:00", first_published: "2026-11-02T09:00:00-05:00",
    location: { name: "Remote - India" }, absolute_url: "https://job-boards.greenhouse.io/stripe/jobs/4001", company_name: "Stripe",
    departments: [{ name: "Engineering" }], offices: [],
    content: "&lt;p&gt;We are hiring.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;3+ years of experience with Node.js&lt;/li&gt;&lt;li&gt;MongoDB &amp;amp; Docker&lt;/li&gt;&lt;/ul&gt;",
    pay_input_ranges: [{ min_cents: 16420000, max_cents: 20000000, currency_type: "USD", title: "The base salary range for this position is:" }] },
  { id: 4002, title: "Data Analyst Intern", first_published: "2026-12-03T09:00:00-05:00", location: { name: "Pune" },
    absolute_url: "https://job-boards.greenhouse.io/stripe/jobs/4002", company_name: "Stripe",
    content: "&lt;p&gt;Learn SQL and Python. Freshers welcome.&lt;/p&gt;" },
  { id: 4003, title: "Product Designer", first_published: "2026-10-01T09:00:00-05:00", location: { name: "Dublin" }, absolute_url: "https://x/4003", company_name: "Stripe",
    content: "&lt;p&gt;Design with Figma.&lt;/p&gt;", application_deadline: "2020-01-01T00:00:00Z" },
] };
const LEVER = [{ id: "uuid-1", text: "Frontend Engineer", categories: { commitment: "Full-time", location: "Toronto", team: "Platform", allLocations: ["Toronto"] },
  country: "CA", workplaceType: "hybrid", createdAt: 1760000000000, hostedUrl: "https://jobs.lever.co/palantir/uuid-1", applyUrl: "https://jobs.lever.co/palantir/uuid-1/apply",
  descriptionPlain: "Build UIs with React and TypeScript.", lists: [{ text: "Requirements", content: "<li>5-7 years of experience</li>" }], additionalPlain: "",
  salaryRange: { currency: "CAD", interval: "per-year-salary", min: 120000, max: 150000 }, salaryDescriptionPlain: "CAD 120-150k" }];
const ASHBY = { jobs: [
  { id: "a1", title: "Senior Product Engineer", department: "Engineering", team: "Product", employmentType: "FullTime", location: "Remote", secondaryLocations: [],
    isRemote: true, workplaceType: "Remote", publishedAt: "2026-11-20T16:33:00.000Z", jobUrl: "https://jobs.ashbyhq.com/linear/a1", applyUrl: "https://jobs.ashbyhq.com/linear/a1/application",
    descriptionPlain: "TypeScript, React, Node.js, PostgreSQL.", isListed: true,
    compensation: { compensationTierSummary: "$180K – $210K • Offers Equity", summaryComponents: [
      { compensationType: "Salary", interval: "1 YEAR", currencyCode: "USD", minValue: 180000, maxValue: 210000 },
      { compensationType: "EquityPercentage", interval: "NONE", currencyCode: null, minValue: 0.05, maxValue: 0.1 }] } },
  { id: "a2", title: "Hidden role", isListed: false, location: "X", descriptionPlain: "x" },
] };
const adzunaPage = () => ({ count: 2, results: [
  { id: "5707560585", title: "Senior <strong>React</strong> Developer", company: { display_name: "Acme India Pvt Ltd" },
    location: { display_name: "Pune, Maharashtra", area: ["India", "Maharashtra", "Pune"] },
    description: "Looking for a <strong>React</strong> developer with 2+ years of experience in JavaScript and Node.js...",
    salary_min: 1200000, salary_max: 1800000, salary_is_predicted: "1", created: "2026-12-05T08:00:00Z",
    redirect_url: "https://www.adzuna.in/land/ad/5707560585?v=1", contract_time: "full_time", contract_type: "permanent", category: { label: "IT Jobs", tag: "it-jobs" } },
  { id: "5707560999", title: "Software Engineer, Backend", company: { display_name: "Stripe" }, location: { display_name: "Remote - India" },
    description: "Backend role.", created: "2026-12-04T08:00:00Z", redirect_url: "https://www.adzuna.in/land/ad/5707560999", contract_time: "full_time" },
] });


// ---------- fetch routing: provider hosts -> stub, everything else -> real network ----------
const realFetch = global.fetch;
const calls = []; let behavior = {};
const PROVIDER_HOSTS = ["api.adzuna.com", "boards-api.greenhouse.io", "api.lever.co", "api.eu.lever.co", "api.ashbyhq.com"];
global.fetch = async (url, opts) => {
  const u = new URL(url);
  if (!PROVIDER_HOSTS.includes(u.hostname)) return realFetch(url, opts);
  calls.push(String(url));
  const respond = (status, body, headers = {}) => ({ ok: status < 400, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body });
  if (behavior.network) throw Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } });
  if (behavior.flaky && behavior.flaky-- > 0) return respond(429, {}, { "retry-after": "0" });
  if (u.hostname === "api.adzuna.com") return respond(200, adzunaPage());
  if (u.hostname === "boards-api.greenhouse.io") {
    if (u.pathname.includes("/nosuchco/")) return respond(404, {});
    if (behavior.ghEmpty) return respond(200, { jobs: [] });
    return respond(200, behavior.gh || GH);
  }
  if (u.hostname === "api.lever.co") return respond(404, { ok: false, error: "Document not found" });
  if (u.hostname === "api.eu.lever.co") return respond(200, LEVER);
  if (u.hostname === "api.ashbyhq.com") return respond(200, ASHBY);
  return respond(500, {});
};

(async () => {
  // ===== A. normalizer unit checks =====
  const N = require("../services/jobs/normalizer");
  ok(N.htmlToText("&lt;p&gt;Hi&lt;/p&gt;&lt;ul&gt;&lt;li&gt;A &amp;amp; B&lt;/li&gt;&lt;/ul&gt;") === "Hi\n\n• A & B", "htmlToText unescapes Greenhouse HTML", JSON.stringify(N.htmlToText("&lt;p&gt;Hi&lt;/p&gt;&lt;ul&gt;&lt;li&gt;A &amp;amp; B&lt;/li&gt;&lt;/ul&gt;")));
  ok(N.cleanLine("Senior <strong>React</strong> Developer") === "Senior React Developer", "Adzuna <strong> highlights stripped from title");
  ok(N.extractExperience("", "Needs 3-5 years of experience in Java").minYears === 3 && N.extractExperience("", "Needs 3-5 years of experience in Java").maxYears === 5, "experience range parsed");
  ok(N.extractExperience("", "5+ years experience").minYears === 5, "experience 5+ parsed");
  ok(N.extractExperience("Fresher role", "").text === "Entry level", "entry level detected");
  ok(N.extractExperience("Engineer", "We value teamwork.") === null, "no experience text -> null (nothing invented)");
  ok(N.detectWorkplace({ location: "Remote - India" }) === "remote" && N.detectWorkplace({ location: "Pune" }) === null, "workplace from location only; unknown stays null");
  ok(N.detectWorkplace({ explicit: "on-site" }) === "onsite" && N.detectWorkplace({ explicit: "unspecified", location: "Pune" }) === null, "Lever on-site / unspecified handled");
  ok(N.normalizePeriod("per-year-salary") === "yearly" && N.normalizePeriod("1 YEAR") === "yearly" && N.normalizePeriod("per-hour-wage") === "hourly" && N.normalizePeriod("NONE") === null, "salary periods");
  ok(N.buildSalary({ min: 0, max: null }) === null, "empty salary -> null");
  ok(N.fingerprint({ company: "Stripe, Inc.", role: "Software Engineer", location: "Remote - US" }) === N.fingerprint({ company: "Stripe", role: "software engineer", location: "Remote – India" }), "fingerprint ignores legal suffix/case/location detail after the city");

  // ===== B. provider adapters =====
  const gh = require("../services/jobs/providers/greenhouse").normalize(GH.jobs[0], { token: "stripe", companyName: "Stripe" });
  ok(gh.salary.min === 164200 && gh.salary.max === 200000 && gh.salary.currency === "USD", "Greenhouse pay: cents -> amounts", JSON.stringify(gh.salary));
  ok(gh.salary.period === null && gh.salary.annualMax === null, "Greenhouse pay period NOT invented");
  ok(gh.postedAt.toISOString().startsWith("2026-11-02"), "Greenhouse uses first_published, not updated_at");
  ok(gh.experience.minYears === 3 && gh.skills.includes("Node.js") && gh.skills.includes("MongoDB") && gh.skills.includes("Docker"), "Greenhouse description -> skills + experience", JSON.stringify(gh.skills));
  ok(gh.workplaceType === "remote" && gh.employmentType === null, "Greenhouse workplace from location; employment type unknown stays null");
  const gh2 = require("../services/jobs/providers/greenhouse").normalize(GH.jobs[1], { token: "stripe", companyName: "Stripe" });
  ok(gh2.salary === null && gh2.employmentType === "internship", "Greenhouse no pay -> null; intern from title");
  const lv = require("../services/jobs/providers/lever").normalize(LEVER[0], { token: "palantir", companyName: "Palantir" });
  ok(lv.salary.period === "yearly" && lv.salary.annualMin === 120000 && lv.postedAt.getFullYear() === 2025 && lv.workplaceType === "hybrid" && lv.employmentType === "full_time", "Lever salary/period/epoch-ms date/workplace/commitment", JSON.stringify([lv.salary, lv.postedAt]));
  ok(lv.description.includes("5-7 years") && lv.experience.minYears === 5, "Lever lists folded into description");
  const ab = require("../services/jobs/providers/ashby").normalize(ASHBY.jobs[0], { token: "linear", companyName: "Linear" });
  ok(ab.salary.min === 180000 && ab.salary.currency === "USD" && ab.salary.period === "yearly", "Ashby uses Salary component only (not equity)", JSON.stringify(ab.salary));
  ok(ab.workplaceType === "remote" && ab.employmentType === "full_time", "Ashby workplace/employment");
  const az = require("../services/jobs/providers/adzuna").normalize(adzunaPage().results[0], "in");
  ok(az.role === "Senior React Developer" && az.salary.currency === "INR" && az.salary.isEstimated === true && az.salary.period === "yearly", "Adzuna: INR from country, predicted salary flagged as estimate", JSON.stringify(az.salary));
  const az2 = require("../services/jobs/providers/adzuna").normalize(adzunaPage().results[1], "in");
  ok(az2.salary === null, "Adzuna no salary -> null (not disclosed)");

  // ===== C. real DB + HTTP =====
  await mongoose.connect("mongodb://127.0.0.1:27017/jobs_test");
  await mongoose.connection.dropDatabase();
  const Job = require("../models/Job"), Application = require("../models/Application"), CompanyBoard = require("../models/CompanyBoard"), Resume = require("../models/Resume");
  await Job.syncIndexes(); await CompanyBoard.syncIndexes();

  const app = express(); app.use(express.json());
  app.use("/api/jobs", require("../routes/jobRoutes"));
  app.use("/api/applications", require("../routes/applicationRoutes"));
  app.use("/api/resume", require("../routes/resumeRoutes"));
  app.use(require("../middleware/errorMiddleware"));
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}/api`;
  const u1 = new mongoose.Types.ObjectId(), u2 = new mongoose.Types.ObjectId();
  const hdr = (id) => ({ Authorization: `Bearer ${jwt.sign({ userId: String(id) }, "testsecret")}`, "Content-Type": "application/json" });
  const call = async (method, path, body, id = u1) => {
    const r = await realFetch(base + path, { method, headers: hdr(id), body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json() };
  };

  // legacy manual job created BEFORE this feature (no new fields at all)
  const legacy = await Job.collection.insertOne({ user: u1, company: "Legacy Co", role: "Tester", location: "Pune" });

  let r = await call("GET", "/jobs/discover", null); ok(r.status === 200, "discover works with only a legacy job present");
  r = await realFetch(base + "/jobs/sources"); ok(r.status === 401, "endpoints require auth");

  // sources + not configured
  r = await call("GET", "/jobs/sources");
  ok(r.data.aggregators[0].configured === false && r.data.suggestions.length > 5 && r.data.aggregators[0].countries.some((c) => c.code === "in"), "sources: Adzuna not configured, suggestions + countries listed");
  r = await call("POST", "/jobs/fetch", { what: "react", where: "Pune" });
  ok(r.status === 503 && r.data.kind === "not_configured", "fetch without Adzuna keys -> clear 503", JSON.stringify(r));
  r = await call("POST", "/jobs/fetch", {}); ok(r.status === 400, "fetch with no query -> 400");

  // Adzuna fetch
  process.env.ADZUNA_APP_ID = "id123"; process.env.ADZUNA_APP_KEY = "SECRETKEY";
  r = await call("POST", "/jobs/fetch", { what: "react developer", where: "Pune", country: "in" });
  ok(r.status === 200 && r.data.inserted === 2 && r.data.fetched === 2, "Adzuna fetch inserts 2", JSON.stringify(r.data));
  const adzCall = calls.find((c) => c.includes("api.adzuna.com"));
  ok(adzCall.includes("/jobs/in/search/1") && adzCall.includes("what=react+developer") && adzCall.includes("where=Pune") && adzCall.includes("app_id=id123"), "Adzuna URL built correctly", adzCall);
  r = await call("POST", "/jobs/fetch", { what: "react developer", where: "Pune", country: "in" });
  ok(r.data.inserted === 0 && r.data.updated === 2, "re-fetch is idempotent: 0 new, 2 updated", JSON.stringify(r.data));
  ok(await Job.countDocuments({ user: u1, source: "adzuna" }) === 2, "no duplicate Adzuna rows in DB");
  r = await call("POST", "/jobs/fetch", { what: "x", country: "zz" }); ok(r.status === 400, "unsupported country -> 400", JSON.stringify(r));

  // tracker is not polluted
  r = await call("GET", "/jobs");
  ok(Array.isArray(r.data) && r.data.length === 1 && r.data[0].company === "Legacy Co", "GET /jobs (tracker) shows only the legacy job, not discovered ones", JSON.stringify(r.data.map((j) => j.company)));

  // company boards
  r = await call("POST", "/jobs/boards", { provider: "greenhouse", token: "nosuchco" });
  ok(r.status === 404 && /No greenhouse job board named/.test(r.data.message), "unknown board -> helpful 404", JSON.stringify(r.data));
  ok(await CompanyBoard.countDocuments({ user: u1 }) === 0, "failed board not stored");
  r = await call("POST", "/jobs/boards", { provider: "greenhouse", token: "../etc/passwd" }); ok(r.status === 400, "malicious board name rejected");
  r = await call("POST", "/jobs/boards", { provider: "greenhouse", token: "https://evil.example.com/stripe" }); ok(r.status === 400, "foreign URL rejected");
  r = await call("POST", "/jobs/boards", { provider: "greenhouse", token: "stripe" });
  ok(r.status === 201 && r.data.result.inserted === 3, "follow Greenhouse board: 3 jobs imported", JSON.stringify(r.data.result));
  ok(calls.some((c) => c.includes("boards/stripe/jobs?content=true&pay_transparency=true")), "Greenhouse URL requests content + pay");
  // cross-source de-dupe: Adzuna 'Stripe - Software Engineer, Backend' (unsaved) replaced by the company's own listing
  ok(await Job.countDocuments({ user: u1, source: "adzuna", company: "Stripe" }) === 0 && await Job.countDocuments({ user: u1, source: "greenhouse", externalId: "4001" }) === 1, "aggregator duplicate replaced by company career page copy", String(r.data.result.replacedDuplicates));
  r = await call("POST", "/jobs/fetch", { what: "react developer", where: "Pune" });
  ok(r.data.skippedDuplicates === 1, "re-fetching Adzuna doesn't resurrect the duplicate", JSON.stringify(r.data));
  r = await call("POST", "/jobs/boards", { provider: "greenhouse", token: "stripe" }); ok(r.status === 400, "following same company twice rejected");
  r = await call("POST", "/jobs/boards", { provider: "lever", token: "https://jobs.eu.lever.co/palantir", companyName: "Palantir" });
  ok(r.status === 201 && r.data.board.region === "eu" && r.data.result.inserted === 1, "Lever: pasted URL parsed, EU host fallback works + region remembered", JSON.stringify(r.data.board));
  r = await call("POST", "/jobs/boards", { provider: "ashby", token: "linear" });
  ok(r.status === 201 && r.data.result.fetched === 1, "Ashby: unlisted job skipped, 1 imported", JSON.stringify(r.data.result));
  r = await call("GET", "/jobs/boards"); ok(r.data.length === 3 && r.data.find((b) => b.token === "palantir").companyName === "Palantir", "boards listed with names");

  // search & filters
  const search = async (qs) => (await call("GET", "/jobs/discover?" + qs)).data;
  r = await search(""); ok(r.total === 7 && r.pages === 1, "discover: all active (legacy 1 + adzuna 1 + gh 3 + lever 1 + ashby 1)", `total=${r.total}`);
  r = await search("q=react"); ok(r.jobs.every((j) => /react/i.test(JSON.stringify(j.skills) + j.role)) && r.total >= 2, "keyword filter", `total=${r.total}`);
  r = await search("source=lever"); ok(r.total === 1 && r.jobs[0].company === "Palantir", "source filter");
  r = await search("workplaceType=remote"); ok(r.jobs.every((j) => j.workplaceType === "remote") && r.total >= 2, "workplace filter", `total=${r.total}`);
  r = await search("employmentType=internship"); ok(r.total === 1 && r.jobs[0].role === "Data Analyst Intern", "employment type filter");
  r = await search("hasSalary=true"); ok(r.jobs.every((j) => j.salary) && r.total === 4, "has-salary filter (4 disclosed)", `total=${r.total}`);
  r = await search("minSalary=170000&salaryCurrency=USD"); ok(r.total === 2 && r.jobs.every((j) => j.salary.currency === "USD"), "min salary + currency filter (Greenhouse period-less + Ashby yearly)", `total=${r.total} ${r.jobs.map((j) => j.company + ":" + j.salary?.max)}`);
  r = await search("minSalary=1500000&salaryCurrency=INR"); ok(r.total === 1 && r.jobs[0].company === "Acme India Pvt Ltd" && r.jobs[0].salary.isEstimated, "INR salary filter; estimate flag exposed");
  r = await search("location=pune"); ok(r.total >= 2, "location filter", `total=${r.total}`);
  r = await search("q=c%2B%2B"); ok(r.status === undefined && r.total === 0, "regex-special query (c++) doesn't crash");
  r = await search("limit=2&page=2&sort=company"); ok(r.jobs.length === 2 && r.page === 2 && r.pages === 4, "pagination + sort", JSON.stringify([r.jobs.length, r.page, r.pages]));
  r = await search("postedWithin=30"); ok(r.jobs.every((j) => new Date(j.postedAt) > new Date(Date.now() - 30 * 864e5)), "posted-within filter");
  const noSalary = (await search("q=intern")).jobs[0]; ok(noSalary.salary === null && noSalary.snippet.length > 0, "undisclosed salary stays null (UI shows 'Not disclosed')");
  r = await realFetch(base + "/jobs/discover", { headers: hdr(u2) }); ok((await r.json()).total === 0, "another user sees none of these jobs");

  // detail, save, unsave, tracked
  const stripeJob = (await search("source=greenhouse&q=backend")).jobs[0];
  r = await call("GET", `/jobs/${stripeJob._id}`);
  ok(r.status === 200 && r.data.description.includes("• 3+ years of experience with Node.js") && r.data.applyUrl.includes("greenhouse.io") && r.data.externalId === "4001", "job details: full description, apply URL, external id");
  r = await call("GET", `/jobs/${stripeJob._id}`, null, u2); ok(r.status === 404, "other user can't read it");
  r = await call("POST", `/jobs/${stripeJob._id}/save`); ok(r.status === 200 && r.data.job.saved === true, "save job");
  r = await call("GET", "/jobs"); ok(r.data.length === 2, "saved job appears in tracker", String(r.data.length));
  r = await call("POST", "/jobs/507f1f77bcf86cd799439011/save"); ok(r.status === 404, "save unknown job -> 404");
  r = await call("DELETE", `/jobs/${stripeJob._id}/save`); ok(r.status === 200, "unsave works");
  r = await call("DELETE", `/jobs/${legacy.insertedId}/save`); ok(r.status === 400, "can't 'unsave' a manual job");

  // applications integration
  r = await call("POST", "/applications", { job: stripeJob._id });
  ok(r.status === 201 && (await Job.findById(stripeJob._id)).saved === true, "creating application auto-saves the discovered job");
  r = await call("DELETE", `/jobs/${stripeJob._id}/save`); ok(r.status === 400 && /application/.test(r.data.message), "can't unsave a job that has an application");
  r = await call("POST", "/applications", { job: stripeJob._id }, u2); ok(r.status === 404, "can't apply using another user's job");
  r = await call("GET", "/jobs/discover?q=backend&source=greenhouse"); ok(r.data.jobs[0].tracked === true, "discover marks tracked jobs");

  // existing-job safety
  r = await call("PUT", `/jobs/${stripeJob._id}`, { company: "Hacked" }); ok(r.status === 400, "imported jobs can't be edited");
  r = await call("PUT", `/jobs/${legacy.insertedId}`, { role: "Senior Tester", user: String(u2), source: "greenhouse", sourceKey: "x" });
  const after = await Job.collection.findOne({ _id: legacy.insertedId });
  ok(r.status === 200 && after.role === "Senior Tester" && String(after.user) === String(u1) && !after.source && !after.sourceKey, "PUT ignores user/source/sourceKey (mass-assignment closed); manual edit still works");
  r = await call("POST", "/jobs", { company: "New Co", role: "Dev", location: "Goa", description: "Uses React", user: String(u2), source: "adzuna" });
  const created = await Job.collection.findOne({ company: "New Co" });
  ok(r.status === 201 && String(created.user) === String(u1) && created.source === "manual", "manual create works; body can't set user/source");
  r = await call("GET", "/jobs?search=c%2B%2B"); ok(r.status === 200, "tracker search with regex chars no longer crashes");

  // expiry: provider drops a job
  behavior.gh = { jobs: [GH.jobs[0], GH.jobs[2]] };       // 4002 (intern) removed
  r = await call("POST", "/jobs/refresh", { force: true });
  const intern = await Job.findOne({ user: u1, externalId: "4002" });
  ok(intern.status === "expired" && intern.expiredReason === "removed_from_board", "job removed from board is marked expired", JSON.stringify(r.data.boards[0]));
  ok(!(await search("q=intern")).jobs.length, "expired jobs hidden from discover by default");
  ok((await search("q=intern&status=expired")).total === 1, "expired jobs viewable with status=expired");
  // reappears
  behavior.gh = null; r = await call("POST", "/jobs/refresh", { force: true });
  ok((await Job.findOne({ user: u1, externalId: "4002" })).status === "active", "job that reappears is reactivated");
  // empty response must not wipe everything
  behavior.ghEmpty = true; r = await call("POST", "/jobs/refresh", { force: true });
  ok(await Job.countDocuments({ user: u1, boardKey: "greenhouse:stripe", status: "active" }) >= 2 && r.data.boards.find((b) => b.board === "stripe").warning, "empty provider response does NOT expire everything (warning instead)");
  behavior.ghEmpty = false;
  // refresh throttling
  r = await call("POST", "/jobs/refresh", {}); ok(r.data.boards.every((b) => b.skipped), "refresh without force skips boards synced <5 min ago");

  // rules: deadline + stale + purge
  r = await call("POST", "/jobs/sync", { force: true });
  const designer = await Job.findOne({ user: u1, externalId: "4003" });
  ok(designer.status === "expired" && designer.expiredReason === "deadline_passed", "past application deadline -> expired", JSON.stringify(designer && [designer.status, designer.expiredReason]));
  await Job.updateOne({ user: u1, source: "adzuna" }, { $set: { lastSeenAt: new Date(Date.now() - 40 * 864e5) } });
  r = await call("POST", "/jobs/sync", {});
  ok(r.data.expired.stale === 1 && (await Job.findOne({ user: u1, source: "adzuna" })).expiredReason === "not_seen_recently", "Adzuna listing not seen for 30+ days -> flagged closed");
  await Job.updateOne({ _id: designer._id }, { $set: { expiredAt: new Date(Date.now() - 45 * 864e5) } });
  const savedExpired = await Job.findOne({ user: u1, source: "lever" });
  await Job.updateOne({ _id: savedExpired._id }, { $set: { status: "expired", expiredAt: new Date(Date.now() - 90 * 864e5), saved: true } });
  r = await call("POST", "/jobs/sync", {});
  ok(!(await Job.findById(designer._id)) && !!(await Job.findById(savedExpired._id)) && !!(await Job.findById(stripeJob._id)), "purge removes old unsaved expired jobs only; saved + applied jobs kept", `purged=${r.data.purged}`);

  // remove board
  r = await call("DELETE", `/jobs/boards/${(await CompanyBoard.findOne({ user: u1, token: "linear" }))._id}`);
  ok(r.status === 200 && await Job.countDocuments({ user: u1, source: "ashby" }) === 0, "unfollow removes unsaved jobs of that board");

  // dashboard stat
  const dash = require("../controllers/dashboardController");
  let out; await dash.getDashboardStats({ userId: u1 }, { json: (d) => (out = d) }, (e) => { throw e; });
  const savedCount = await Job.countDocuments({ user: u1, saved: { $ne: false } });
  ok(out.totalJobs === savedCount && out.totalJobs < await Job.countDocuments({ user: u1 }), "dashboard 'Total Jobs' counts saved jobs only", JSON.stringify([out.totalJobs, savedCount]));

  // ===== D. resume matching sees fetched jobs =====
  await Resume.create({ user: u1, fileName: "r.pdf", text: "x".repeat(60), skills: ["React", "JavaScript", "Node.js", "TypeScript"], roles: ["Frontend", "Full Stack", "Software"] });
  r = await call("GET", "/resume/matches?minScore=30");
  const matched = r.data.matches.map((m) => m.company);
  ok(r.status === 200 && matched.includes("Acme India Pvt Ltd") === false /* adzuna one is expired now */ && r.data.matches.every((m) => m.applyUrl !== undefined), "resume matches include fetched jobs and expose apply URL", JSON.stringify(matched));
  await Job.updateOne({ user: u1, source: "adzuna" }, { $set: { status: "active" } });
  r = await call("GET", "/resume/matches?minScore=30");
  const acme = r.data.matches.find((m) => m.company === "Acme India Pvt Ltd");
  ok(!!acme && acme.saved === false && acme.matchedSkills.includes("React"), "fetched Adzuna job matched against resume skills", JSON.stringify(acme));
  r = await call("POST", "/resume/auto-apply", { minScore: 30, jobIds: [acme.jobId] });
  ok(r.status === 201 && (await Job.findOne({ user: u1, source: "adzuna" })).saved === true && await Application.countDocuments({ user: u1, job: acme.jobId }) === 1, "auto-apply creates application and saves the fetched job");

  // ===== E. http client behaviour =====
  const { getJson, redact } = require("../services/jobs/httpClient");
  behavior = { flaky: 2 };
  const t0 = Date.now(); const body = await getJson("https://boards-api.greenhouse.io/v1/boards/stripe/jobs", { provider: "greenhouse" });
  ok(Array.isArray(body.jobs) && behavior.flaky <= 0, "429 responses retried (honouring Retry-After) then succeed");
  behavior = { network: true };
  try { await getJson("https://api.ashbyhq.com/x?app_key=SECRETKEY", { provider: "ashby", retries: 1 }); ok(false, "network failure should throw"); }
  catch (e) { ok(e.kind === "network" && !e.message.includes("SECRETKEY"), "network failure -> ProviderError(network), no secrets in message", e.message); }
  ok(redact("https://x/?app_id=1&app_key=SECRET&what=a") === "https://x/?app_id=***&app_key=***&what=a", "redact() hides keys");
  behavior = {};
  // rate limiter
  const { createRateLimiter } = require("../utils/rateLimit");
  const lim = createRateLimiter({ windowMs: 1000, max: 2 }); let hits = 0, blocked = 0;
  for (let i = 0; i < 4; i++) lim({ userId: "z" }, { set() {}, status() { blocked++; return { json() {} }; } }, () => hits++);
  ok(hits === 2 && blocked === 2, "rate limiter blocks after max");

  console.log(`\n${pass} passed, ${fail} failed`);
  srv.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("TEST CRASH", e); process.exit(2); });
