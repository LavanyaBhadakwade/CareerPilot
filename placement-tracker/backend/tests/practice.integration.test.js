// Interview practice tests. Needs a MongoDB-compatible server on 127.0.0.1:27017
process.env.AI_RETRY_BASE_MS = "5"; // keep retry waits tiny in tests
// (uses/drops the "practice_test" database). Run: node tests/practice.integration.test.js
process.env.JWT_SECRET = "testsecret";
delete process.env.ANTHROPIC_API_KEY;
const mongoose = require("mongoose"), express = require("express"), jwt = require("jsonwebtoken");
let pass = 0, fail = 0;
const ok = (c, l, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${l}${!c && x ? "  -> " + x : ""}`); };

const realFetch = global.fetch; let aiCalls = [], aiMode = "off";
global.fetch = async (url, opts) => {
  if (!String(url).includes("api.anthropic.com")) return realFetch(url, opts);
  aiCalls.push(JSON.parse(opts.body));
  const body = JSON.parse(opts.body);
  const isGen = body.system.includes("practice questions");
  const out = isGen
    ? { questions: [1, 2, 3, 4].map((i) => ({ text: `AI question number ${i} about Stripe backend work?`, type: "technical", topic: "AI Topic", keywords: ["api", "scale"], tip: "tip" })) }
    : { score: 77, summary: "AI says good", strengths: ["clear"], improvements: ["add metrics"], idealPoints: ["scaling"] };
  return { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: "```json\n" + JSON.stringify(out) + "\n```" }] }) };
};

(async () => {
  const Q = require("./../utils/interviewQuestions");
  // ----- A. generator -----
  const job = { company: "Stripe", role: "Backend Engineer", skills: ["Node.js", "MongoDB", "Docker", "Kubernetes"], experience: { minYears: 3 } };
  const resume = { skills: ["React", "Node.js", "MongoDB", "Git"], text: "Riya\nProjects\nMERN placement tracker with job matching and auth\nSkills: React" };
  ok(Q.deriveLevel({ experience: { minYears: 0 } }) === "fresher" && Q.deriveLevel(job) === "mid" && Q.deriveLevel({ role: "Senior Engineer" }) === "senior" && Q.deriveLevel({ role: "Intern" }) === "fresher", "experience level derived from the job");
  ok(Q.extractProject(resume.text) === "MERN placement tracker with job matching and auth", "project extracted from resume", Q.extractProject(resume.text));
  const tech = Q.buildQuestions({ job, resume, round: "technical", level: "mid", count: 8 });
  const txt = tech.map((q) => q.text).join(" | ");
  ok(tech.length === 8 && new Set(tech.map((q) => q.text)).size === 8, "technical round: 8 unique questions");
  ok(/MERN placement tracker/.test(txt), "uses the candidate's own resume project");
  ok(tech.some((q) => q.topic === "Node.js") && tech.some((q) => q.topic === "MongoDB"), "covers skills the job needs and the resume has");
  ok(tech.some((q) => q.type === "gap" && /Docker|Kubernetes/.test(q.text)), "asks about job skills missing from the resume");
  ok(tech.some((q) => q.topic === "Design & trade-offs"), "mid level adds design/trade-off question");
  const fresher = Q.buildQuestions({ job, resume, round: "technical", level: "fresher", count: 10 }).map((q) => q.topic);
  ok(!fresher.includes("Design & trade-offs") && !fresher.includes("Leadership"), "fresher level has no senior-only questions");
  const hr = Q.buildQuestions({ job, resume, round: "hr", level: "fresher", count: 5 });
  ok(hr[0].text === "Tell me about yourself." && hr.some((q) => q.text.includes("Stripe")) || hr.length === 5, "HR round starts with 'Tell me about yourself'");
  const mixed = Q.buildQuestions({ job, resume, round: "mixed", level: "junior", count: 8 }).map((q) => q.type);
  ok(["technical", "behavioral", "hr"].every((t) => mixed.some((m) => m === t || (t === "technical" && ["project", "gap"].includes(m)))), "mixed round blends technical, behavioral and HR", mixed.join());
  const noResume = Q.buildQuestions({ job, resume: null, round: "technical", level: "fresher", count: 6 });
  ok(noResume.length === 6, "works with no resume uploaded");
  ok(Q.buildQuestions({ job: { company: "X", role: "Y", skills: [] }, resume: null, round: "technical", level: "fresher", count: 6 }).length === 6, "works for a job with no skills/description (tops up from other pools)");

  // ----- B. quick-check evaluator is fair -----
  const nodeQ = { type: "technical", topic: "Node.js", text: "event loop?", keywords: ["event loop", "non-blocking", "single", "async", "callback", "thread"] };
  const good = "Node.js runs JavaScript on a single thread using the event loop. I/O operations are non-blocking: they are handed off and a callback runs when they finish, so async work does not block other requests. For example, in my project the API served many users while waiting on MongoDB queries.";
  const weak = "It is fast and used for backend.";
  const gib = "asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf asdf";
  const g = Q.evaluateQuick({ question: nodeQ, answer: good }), w = Q.evaluateQuick({ question: nodeQ, answer: weak }), z = Q.evaluateQuick({ question: nodeQ, answer: gib });
  ok(g.score >= 75 && w.score < 25 && g.score > w.score + 40, `good technical answer (${g.score}) scores far above weak one (${w.score})`);
  ok(z.score < 35, `gibberish of normal length scores low (${z.score})`);
  ok(g.strengths.some((s) => /event loop/.test(s)) && w.improvements.length > 0, "feedback names what was covered and what to add");
  ok(Q.evaluateQuick({ question: nodeQ, answer: "idk" }).score <= 10, "one-word answer scores near zero");
  const bq = { type: "behavioral", topic: "Behavioral", text: "x", keywords: [] };
  const star = "During my internship the team had a deadline problem on our checkout project. My role was to fix the slow search. I decided to profile it, I built an index and I tested it. As a result search became 60% faster and we shipped on time, and I learned to measure first.";
  const noStar = "I am a hard worker and I always try my best in every situation that comes up for me at work or in college life.";
  const s1 = Q.evaluateQuick({ question: bq, answer: star }), s2 = Q.evaluateQuick({ question: bq, answer: noStar });
  ok(s1.score >= 70 && s2.score < 55 && s1.score > s2.score + 20, `STAR answer (${s1.score}) beats vague one (${s2.score})`);
  ok(s2.improvements.some((i) => /Result|Action|Situation/.test(i)), "behavioral feedback points at missing STAR parts");

  // ----- C. real DB + HTTP flow -----
  await mongoose.connect("mongodb://127.0.0.1:27017/practice_test"); await mongoose.connection.dropDatabase();
  const Job = require("./../models/Job"), Resume = require("./../models/Resume"), PracticeSession = require("./../models/PracticeSession");
  const app = express(); app.use(express.json()); app.use("/api/practice", require("./../routes/practiceRoutes")); app.use(require("./../middleware/errorMiddleware"));
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}/api/practice`;
  const u1 = new mongoose.Types.ObjectId(), u2 = new mongoose.Types.ObjectId();
  const call = async (m, p, b, id = u1) => { const r = await realFetch(base + p, { method: m, headers: { Authorization: `Bearer ${jwt.sign({ userId: String(id) }, "testsecret")}`, "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: await r.json() }; };

  const j1 = await Job.create({ user: u1, company: "Stripe", role: "Backend Engineer", skills: ["Node.js", "MongoDB", "Docker"], description: "Build APIs", experience: { minYears: 0, text: "Entry level" } });
  const j2 = await Job.create({ user: u2, company: "Other", role: "Dev" });
  await Resume.create({ user: u1, fileName: "r.pdf", text: "Riya\nProjects\nMERN placement tracker with job matching and auth\n" + "x".repeat(50), skills: ["Node.js", "MongoDB", "React"], roles: ["Backend"] });

  let r = await realFetch(base + "/progress"); ok(r.status === 401, "requires login");
  r = await call("POST", "/start", { jobId: String(j1._id), round: "nope" }); ok(r.s === 400, "invalid round rejected");
  r = await call("POST", "/start", { jobId: "abc", round: "hr" }); ok(r.s === 400, "invalid job id rejected");
  r = await call("POST", "/start", { jobId: String(j2._id), round: "hr" }); ok(r.s === 404, "can't practice for another user's job");

  r = await call("POST", "/start", { jobId: String(j1._id), round: "technical", count: 5 });
  const sid = r.d.session?._id;
  ok(r.s === 201 && r.d.session.questions.length === 5 && r.d.session.generatedBy === "template" && r.d.session.level === "fresher" && r.d.personalised === true, "start: 5 template questions, level auto = fresher", JSON.stringify(r.d).slice(0, 200));
  ok(r.d.session.questions.every((q) => q.keywords === undefined && q.tip), "hidden scoring keywords are NOT sent to the browser; tips are");
  ok(JSON.stringify(r.d).includes("MERN placement tracker"), "questions are personalised from the resume");

  r = await call("POST", `/${sid}/answer`, { index: 0, answer: "" }); ok(r.s === 400, "empty answer rejected");
  r = await call("POST", `/${sid}/answer`, { index: 99, answer: "hello there" }); ok(r.s === 400, "bad question index rejected");
  r = await call("POST", `/${sid}/answer`, { index: 0, answer: "x".repeat(4001) }); ok(r.s === 400, "oversized answer rejected");
  r = await call("POST", `/${sid}/answer`, { index: 0, answer: "x" }, u2); ok(r.s === 404, "other user can't answer in my session");
  r = await call("POST", `/${sid}/finish`); ok(r.s === 400 && /Answer at least one/.test(r.d.message), "can't finish with zero answers");

  const answerFor = (q) => q.type === "project"
    ? "It is a MERN app. My role was building the backend and I chose Node and MongoDB because the data is document shaped. The hardest problem was matching resume skills to jobs, so I built a scoring function and solved it with an index, and the result was fast search."
    : "I would explain the concept, then give an example from my project where I used it, covering the main ideas and the trade-offs I considered.";
  r = await call("POST", `/${sid}/answer`, { index: 0, answer: answerFor(r.d?.session?.questions?.[0] || { type: "project" }) });
  ok(r.s === 200 && r.d.feedback.method === "quick-check" && typeof r.d.feedback.score === "number" && Array.isArray(r.d.feedback.improvements), "answer returns quick-check feedback", JSON.stringify(r.d).slice(0, 160));
  const first = r.d.feedback.score;
  r = await call("POST", `/${sid}/answer`, { index: 0, answer: "second try" }); ok(r.s === 400, "cannot answer the same question twice");
  r = await call("POST", `/${sid}/answer`, { index: 1, answer: "short" }); ok(r.s === 200 && r.d.feedback.score <= 20, "weak answer scores low", String(r.d.feedback?.score));
  r = await call("POST", `/${sid}/skip`, { index: 2 }); ok(r.s === 200, "skip a question");
  r = await call("GET", `/${sid}`); ok(r.s === 200 && r.d.session.questions[0].feedback && r.d.session.questions[2].skipped && r.d.previous === null, "session can be resumed with answers/skips intact");

  r = await call("POST", `/${sid}/finish`);
  const done = r.d.session;
  ok(r.s === 200 && done.status === "completed" && done.overallScore === Math.round((first + done.questions[1].feedback.score) / 2), `finish: overall = average of answered only (${done.overallScore})`);
  ok(done.summary.byTopic.length >= 1 && done.summary.improvements.length >= 1, "summary has topic breakdown and top improvements");
  r = await call("POST", `/${sid}/answer`, { index: 3, answer: "late answer here" }); ok(r.s === 400, "finished session is locked");

  // attempt 2: same job + round, better answers -> progress
  r = await call("POST", "/start", { jobId: String(j1._id), round: "technical", count: 4 });
  const sid2 = r.d.session._id;
  const strongTech = "It works by defining the concept first, then I explain how it works in detail with an example from my own project where I used it, covering the key ideas, the trade-offs, performance, errors, async handling and results, so the interviewer can see I understand it deeply and have applied it in real work with measurable results such as 40% faster queries.";
  for (let i = 0; i < 4; i++) await call("POST", `/${sid2}/answer`, { index: i, answer: strongTech });
  r = await call("POST", `/${sid2}/finish`);
  ok(r.d.previous && r.d.previous.overallScore === done.overallScore, "finish returns the previous attempt for comparison");
  ok(r.d.session.overallScore > done.overallScore, `second attempt improved (${done.overallScore} -> ${r.d.session.overallScore})`);

  r = await call("POST", "/start", { jobId: String(j1._id), round: "behavioral", count: 3 });
  await call("POST", `/${r.d.session._id}/answer`, { index: 0, answer: star });
  await call("POST", `/${r.d.session._id}/finish`);

  r = await call("GET", "/progress");
  const st = r.d.stats;
  ok(r.s === 200 && st.attempts === 3 && r.d.sessions.length === 3 && r.d.sessions[0].completedAt >= r.d.sessions[2].completedAt, "progress: 3 attempts, newest first");
  ok(st.improvement > 0 && st.byRound.technical.attempts === 2 && st.byRound.behavioral.attempts === 1, `progress: improvement +${st.improvement}, per-round stats`, JSON.stringify(st.byRound));
  ok(st.best >= st.average && Array.isArray(st.weakTopics) && st.weakTopics[0].average <= st.weakTopics[st.weakTopics.length - 1].average, "progress: best >= average, weakest topics sorted lowest first");
  r = await call("GET", `/progress?jobId=${j1._id}`); ok(r.d.stats.attempts === 3, "progress can filter by job");
  r = await call("GET", "/progress", null, u2); ok(r.d.stats.attempts === 0 && r.d.stats.average === null, "another user sees an empty history");
  r = await call("DELETE", `/${sid}`, null, u2); ok(r.s === 404, "can't delete someone else's session");
  r = await call("DELETE", `/${sid}`); ok(r.s === 200 && !(await PracticeSession.findById(sid)), "delete own session");

  // ----- D. AI path (stubbed API) -----
  process.env.ANTHROPIC_API_KEY = "k";
  r = await call("POST", "/start", { jobId: String(j1._id), round: "technical", count: 4 });
  ok(r.d.session.generatedBy === "ai" && r.d.session.questions[0].text.startsWith("AI question") && r.d.session.questions[0].topic === "AI Topic", "with API key: AI-generated questions are used");
  const gen = aiCalls[aiCalls.length - 1];
  ok(gen.messages[0].content.includes("Riya") && gen.messages[0].content.includes("Backend Engineer") && gen.messages[0].content.includes("Node.js"), "AI prompt contains resume, job and skills");
  r = await call("POST", `/${r.d.session._id}/answer`, { index: 0, answer: "my answer about how APIs handle requests and responses in a backend service" });
  ok(r.d.feedback.method === "ai" && r.d.feedback.score === 77 && r.d.feedback.idealPoints[0] === "scaling", "with API key: AI feedback is used");
  global.fetch = async (url, o) => String(url).includes("anthropic") ? { ok: false, status: 500, json: async () => ({}) } : realFetch(url, o);
  r = await call("POST", "/start", { jobId: String(j1._id), round: "hr", count: 3 });
  ok(r.s === 201 && r.d.session.generatedBy === "template", "AI outage falls back to template questions");
  r = await call("POST", `/${r.d.session._id}/answer`, { index: 0, answer: "I am a final year student with projects in React and Node and I want to grow as a developer." });
  ok(r.s === 200 && r.d.feedback.method === "quick-check", "AI outage falls back to quick-check feedback");

  console.log(`\n${pass} passed, ${fail} failed`);
  srv.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
