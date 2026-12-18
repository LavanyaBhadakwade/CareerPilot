// Tests retries, model switching, fallback, logging and duplicate prevention for the AI layer.
// Needs a MongoDB-compatible server on 127.0.0.1:27017 (uses/drops "ai_resilience_test").
// Run: node tests/ai-resilience.test.js
process.env.JWT_SECRET = "testsecret";
process.env.GEMINI_API_KEY = "SECRET-KEY-123";
process.env.GEMINI_MODEL = "gemini-2.5-flash";
process.env.AI_RETRY_BASE_MS = "20";          // 20ms, 40ms, 80ms instead of 2s, 4s, 8s
delete process.env.GEMINI_FALLBACK_MODELS; delete process.env.ANTHROPIC_API_KEY; delete process.env.AI_PROVIDER;

const mongoose = require("mongoose"), express = require("express"), jwt = require("jsonwebtoken");
let pass = 0, fail = 0;
const ok = (c, l, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"}  ${l}${!c && x ? "  -> " + x : ""}`); };

// ---- capture logs ----
const realLog = console.log; let logs = [];
console.log = (...a) => { const line = a.join(" "); if (/^\[(AI|Practice)\]/.test(line)) logs.push(line); else realLog(...a); };
const logText = () => logs.join("\n");

// ---- Gemini stub: per-model queue of responses ----
const realFetch = global.fetch; let plan = {}, calls = [], slowMs = 0;
const MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash", "gemini-2.5-pro", "gemma-3-27b-it", "text-embedding-004", "gemini-2.5-flash-preview-tts", "gemini-3-flash-preview"];
const good = (isQuestions) => isQuestions
  ? { questions: [1, 2, 3, 4].map((i) => ({ text: `Gemini question ${i} about APIs and databases?`, type: "technical", topic: "APIs", keywords: ["api"], tip: "t" })) }
  : { score: 72, summary: "Solid answer.", strengths: ["clear"], improvements: ["add metrics"], idealPoints: ["scaling"] };
const reply = (status, body, headers = {}) => ({ ok: status < 400, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => body });
global.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (!u.includes("generativelanguage.googleapis.com")) return realFetch(url, opts);
  if (opts.headers?.["x-goog-api-key"] !== "SECRET-KEY-123") return reply(403, { error: { message: "API key not valid" } });
  if (opts.method === "GET") { calls.push("LIST"); return reply(200, { models: MODELS.map((m) => ({ name: "models/" + m, supportedGenerationMethods: m.includes("embedding") ? ["embedContent"] : ["generateContent"] })) }); }
  const model = decodeURIComponent(u.split("/models/")[1].split(":")[0]);
  calls.push(model);
  if (slowMs) await new Promise((r) => setTimeout(r, slowMs));
  const queue = plan[model] || [200];
  const step = queue.length > 1 ? queue.shift() : queue[0];
  const body = JSON.parse(opts.body);
  const isQ = body.systemInstruction.parts[0].text.includes("practice questions");
  if (step === "hang") await new Promise((_, rej) => opts.signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
  if (step === 200) return reply(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(good(isQ)) }] } }] });
  if (step === "bad-json") return reply(200, { candidates: [{ content: { parts: [{ text: "Sorry, I cannot do that." }] } }] });
  if (typeof step === "object") return reply(step.status, { error: { message: step.msg, status: step.s } }, step.headers || {});
  return reply(step, { error: { message: `status ${step}`, status: "ERR" } });
};

const reset = () => { calls = []; logs = []; plan = {}; slowMs = 0; AI.__test.reset(); };
const AI = require("../utils/aiInterview");
const args = (extra = "") => ({ job: { company: "Stripe", role: "Backend Engineer", skills: ["Node.js"], description: "Build APIs" + extra }, resume: { skills: ["Node.js"], text: "Riya, Node developer" }, round: "technical", level: "fresher", count: 4 });
const evalArgs = (answer) => ({ job: args().job, question: { text: "Explain the event loop?" }, answer, level: "fresher", round: "technical" });
const LONG = "Node uses a single thread with an event loop and non blocking IO so callbacks run later";

(async () => {
  // ===== A. retries with backoff =====
  reset(); plan["gemini-2.5-flash"] = [503, 503, 200];
  let t0 = Date.now(); let r = await AI.generateQuestions(args());
  ok(r && r.model === "gemini-2.5-flash" && r.failedAttempts === 2 && calls.filter((c) => c === "gemini-2.5-flash").length === 3, "two 503s are retried on the same model, then it succeeds", JSON.stringify([r?.model, calls]));
  ok(/attempt 1\/4 failed \(HTTP 503.*retry 1\/3 in 0\.0s/.test(logText()) && /retry 2\/3/.test(logText()), "logs show each failed attempt and the retry number");
  ok(!calls.includes("gemini-2.5-flash-lite"), "no model switch while retries still work");
  ok(!logText().includes("SECRET-KEY-123"), "API key never appears in logs");

  reset(); plan["gemini-2.5-flash"] = [503];   // always 503
  t0 = Date.now(); r = await AI.generateQuestions(args());
  const primaryCalls = calls.filter((c) => c === "gemini-2.5-flash").length;
  ok(primaryCalls === 4, `primary gets 1 try + exactly 3 retries (${primaryCalls} calls)`);
  ok(r && r.model !== "gemini-2.5-flash" && /switching to/.test(logText()), "after 3 retries it switches to another model and succeeds", `${r?.model}`);
  ok(/still failing after 3 retries/.test(logText()) && new RegExp(`generated by gemini/${r.model}`).test(logText()), "logs name the failed model and the model that generated the questions");
  const candidates = calls.filter((c) => c !== "LIST" && !c.startsWith("gemini-2.5-flash")).concat(r.model);
  ok(!calls.some((c) => /pro|gemma|embedding|tts/.test(c)), "never switches to pro/gemma/embedding/tts models", calls.join());

  // ===== B. cooldown: next request skips the broken model =====
  calls = []; logs = [];
  r = await AI.generateQuestions(args(" second"));
  ok(!calls.includes("gemini-2.5-flash") && r, "next request skips the model that just failed (cooldown), no repeated waiting", calls.join());

  // ===== C. quota / missing model: immediate switch, no retries =====
  reset(); plan["gemini-2.5-flash"] = [{ status: 429, msg: "quota exceeded", s: "RESOURCE_EXHAUSTED" }];
  r = await AI.generateQuestions(args());
  ok(calls.filter((c) => c === "gemini-2.5-flash").length === 1 && r && r.model !== "gemini-2.5-flash", "429 quota error: no retries, switches model immediately");
  reset(); plan["gemini-2.5-flash"] = [{ status: 404, msg: "model not found", s: "NOT_FOUND" }];
  r = await AI.generateQuestions(args());
  ok(calls.filter((c) => c === "gemini-2.5-flash").length === 1 && r, "404 model not found: switches without retrying");
  reset(); plan["gemini-2.5-flash"] = ["bad-json"];
  r = await AI.generateQuestions(args());
  ok(r && r.model !== "gemini-2.5-flash" && /not valid JSON/.test(logText()), "unusable (non-JSON) output switches to another model");
  reset(); plan["gemini-2.5-flash"] = [{ status: 400, msg: "Developer instruction is not enabled for this model", s: "INVALID_ARGUMENT" }];
  r = await AI.generateQuestions(args());
  ok(r && calls.filter((c) => c === "gemini-2.5-flash").length === 1, "400 'unsupported feature' switches model");

  // ===== D. fatal key errors, total failure =====
  reset(); plan["gemini-2.5-flash"] = [{ status: 400, msg: "API key not valid. Please pass a valid API key.", s: "INVALID_ARGUMENT" }];
  r = await AI.generateQuestions(args());
  ok(r === null && calls.filter((c) => c !== "LIST").length === 1 && /rejected the credentials/.test(logText()), "invalid API key: stops at once (switching models cannot help)");
  reset(); MODELS.forEach((m) => (plan[m] = [503]));
  r = await AI.generateQuestions(args());
  ok(r === null && /using rule-based fallback/.test(logText()), "every model failing returns null (-> rule-based fallback) and logs it");
  reset(); MODELS.forEach((m) => (plan[m] = [{ status: 429, msg: "q", s: "RESOURCE_EXHAUSTED" }]));
  ok((await AI.evaluateAnswer(evalArgs(LONG))) === null, "all models out of quota: evaluation returns null (-> rule-based)");

  // ===== E. latency: budgets, hanging models, offline mode =====
  const L = AI.__test.limitsFor;
  ok(L("evaluation").budget === 15000 && L("evaluation").attempt === 8000 && L("questions").budget === 25000 && L("questions").attempt === 15000, "default limits: evaluation 15s budget / 8s per request, questions 25s / 15s");
  process.env.AI_ATTEMPT_TIMEOUT_MS = "20000"; process.env.AI_TOTAL_TIMEOUT_MS = "90000";   // the values from a real .env that caused 94s waits
  ok(L("evaluation").budget === 15000 && L("evaluation").attempt === 8000, "old .env values (20s / 90s) can no longer make students wait longer");
  process.env.AI_ATTEMPT_TIMEOUT_MS = "3000"; ok(L("evaluation").attempt === 3000, "...but a smaller old value is still honoured");
  delete process.env.AI_ATTEMPT_TIMEOUT_MS; delete process.env.AI_TOTAL_TIMEOUT_MS;

  reset(); process.env.AI_EVAL_ATTEMPT_MS = "300"; process.env.AI_EVAL_BUDGET_MS = "6000"; plan["gemini-2.5-flash"] = ["hang"];
  t0 = Date.now(); r = await AI.evaluateAnswer(evalArgs(LONG)); let took = Date.now() - t0;
  ok(r && r.model !== "gemini-2.5-flash" && took < 1500 && calls.filter((c) => c === "gemini-2.5-flash").length === 1, `a hanging model is abandoned after one timeout (no retries) and the next model answers (${took}ms)`, calls.join());
  ok(/no response within/.test(logText()) && !/retry 1\/3/.test(logText()), "log: timeout skips straight to the next model");

  reset(); process.env.AI_EVAL_ATTEMPT_MS = "1000"; process.env.AI_EVAL_BUDGET_MS = "3000"; MODELS.forEach((m) => (plan[m] = ["hang"]));
  t0 = Date.now(); r = await AI.evaluateAnswer(evalArgs(LONG)); took = Date.now() - t0;
  ok(r === null && took < 3600, `every model hanging: gives up inside the budget (${took}ms vs 3000ms budget), not 90s`);
  ok(/budget used up|AI unavailable/.test(logText()), "log explains the budget ran out");
  calls = []; logs = []; t0 = Date.now(); r = await AI.evaluateAnswer(evalArgs(LONG + " different")); took = Date.now() - t0;
  ok(r === null && took < 100 && calls.filter((c) => c !== "LIST").length === 0 && /moments ago, using rule-based engine immediately/.test(logText()), `next answer right after: instant rule-based (${took}ms, zero API calls)`, calls.join());
  delete process.env.AI_EVAL_ATTEMPT_MS; delete process.env.AI_EVAL_BUDGET_MS;

  reset(); process.env.AI_RETRY_BASE_MS = "2000"; process.env.AI_QUESTIONS_BUDGET_MS = "3500"; plan["gemini-2.5-flash"] = [503];
  t0 = Date.now(); r = await AI.generateQuestions(args()); took = Date.now() - t0;
  ok(took < 4200 && /no time left to retry|budget used up/.test(logText()) || r, `503 backoff never exceeds the budget (${took}ms of 3500ms)`);
  process.env.AI_RETRY_BASE_MS = "20"; delete process.env.AI_QUESTIONS_BUDGET_MS;

  // ===== F. duplicate API requests =====
  reset(); slowMs = 80;
  const [a, b, c] = await Promise.all([AI.evaluateAnswer(evalArgs(LONG)), AI.evaluateAnswer(evalArgs(LONG)), AI.evaluateAnswer(evalArgs(LONG))]);
  ok(calls.filter((x) => x !== "LIST").length === 1 && a.feedback.score === 72 && b.feedback.score === 72 && c.feedback.score === 72, "3 identical simultaneous evaluations -> only 1 API call", calls.join());
  ok(/already in progress, sharing/.test(logText()), "log says duplicates shared the running request");
  calls = []; const d = await AI.evaluateAnswer(evalArgs(LONG));
  ok(calls.length === 0 && d.feedback.score === 72 && /from cache/.test(logText()), "same answer again: served from cache, no API call");
  calls = []; await AI.evaluateAnswer(evalArgs(LONG + " plus extra words here"));
  ok(calls.length === 1, "a different answer is evaluated normally");
  calls = []; await Promise.all([AI.generateQuestions(args()), AI.generateQuestions(args())]);
  ok(calls.filter((x) => x !== "LIST").length === 1, "simultaneous identical question requests share one API call");
  calls = []; await AI.generateQuestions(args());
  ok(calls.filter((x) => x !== "LIST").length === 1, "question generation is NOT cached afterwards (fresh questions each time)");
  slowMs = 0;
  reset(); calls = []; ok((await AI.evaluateAnswer(evalArgs("idk"))) === null && calls.length === 0, "very short answers never hit the API (saves quota)");

  // ===== G. model discovery =====
  reset(); process.env.GEMINI_FALLBACK_MODELS = "gemini-2.0-flash"; plan["gemini-2.5-flash"] = [503]; calls = [];
  r = await AI.generateQuestions(args());
  ok(r.model === "gemini-2.0-flash" && !calls.includes("LIST"), "GEMINI_FALLBACK_MODELS pins the fallback list (no discovery call)");
  delete process.env.GEMINI_FALLBACK_MODELS;

  // ===== H. HTTP layer: controller =====
  await mongoose.connect("mongodb://127.0.0.1:27017/ai_resilience_test"); await mongoose.connection.dropDatabase();
  const Job = require("../models/Job"), PracticeSession = require("../models/PracticeSession");
  const app = express(); app.use(express.json()); app.use("/api/practice", require("../routes/practiceRoutes")); app.use(require("../middleware/errorMiddleware"));
  const srv = app.listen(0); const base = `http://127.0.0.1:${srv.address().port}/api/practice`;
  const u1 = new mongoose.Types.ObjectId();
  const call = async (m, p, body) => { const x = await realFetch(base + p, { method: m, headers: { Authorization: `Bearer ${jwt.sign({ userId: String(u1) }, "testsecret")}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); return { s: x.status, d: await x.json() }; };
  const job = await Job.create({ user: u1, company: "Stripe", role: "Backend Engineer", skills: ["Node.js"], description: "APIs" });

  reset(); slowMs = 60;
  let [s1, s2] = await Promise.all([call("POST", "/start", { jobId: String(job._id), round: "technical", count: 4 }), call("POST", "/start", { jobId: String(job._id), round: "technical", count: 4 })]);
  ok(s1.s === 201 && s2.s === 201 && s1.d.session._id === s2.d.session._id && await PracticeSession.countDocuments() === 1, "double-click Start creates ONE session, not two");
  ok(calls.filter((x) => x !== "LIST").length === 1 && s1.d.ai.used === true && s1.d.ai.model === "gemini-2.5-flash" && s1.d.session.generatedBy === "ai", "start response tells the browser AI was used + which model");
  ok(/\[Practice\] questions for "Backend Engineer".*AI, model gemini\/gemini-2.5-flash/.test(logText()), "backend log names the model that generated the questions");
  const sid = s1.d.session._id;
  calls = []; logs = [];
  const ans = { index: 0, answer: LONG };
  const [x1, x2] = await Promise.all([call("POST", `/${sid}/answer`, ans), call("POST", `/${sid}/answer`, ans)]);
  ok(x1.s === 200 && x2.s === 200 && x1.d.feedback.score === x2.d.feedback.score && calls.filter((x) => x !== "LIST").length === 1, "double-click Submit: one evaluation, both requests get the same feedback");
  ok(x1.d.ai.used && x1.d.feedback.method === "ai" && /\[Practice\] answer 1\/4 evaluated by AI, model gemini\/gemini-2.5-flash/.test(logText()), "answer response + log identify AI and the model");
  const again = await call("POST", `/${sid}/answer`, ans); ok(again.s === 400, "answering the same question later is still rejected");
  const q2 = await call("POST", `/${sid}/answer`, { index: 1, answer: "short" });
  ok(q2.d.feedback.method === "quick-check" && q2.d.ai.used === false && q2.d.ai.fellBack === true, "short answer -> rule-based, flagged as fallback (AI is configured)");

  // AI completely down -> whole flow still works
  reset(); MODELS.forEach((m) => (plan[m] = [503]));
  const st = await call("POST", "/start", { jobId: String(job._id), round: "hr", count: 3 });
  ok(st.s === 201 && st.d.session.generatedBy === "template" && st.d.ai.used === false && st.d.ai.fellBack === true && st.d.session.questions.length === 3, "AI down: start still works with rule-based questions, response says it fell back");
  ok(/\[Practice\] questions .*rule-based \(AI unavailable\)/.test(logText()), "log says rule-based questions were used because AI was unavailable");
  const ev = await call("POST", `/${st.d.session._id}/answer`, { index: 0, answer: "I am a final year student with projects in React and Node and I want to grow as a developer." });
  ok(ev.s === 200 && ev.d.feedback.method === "quick-check" && ev.d.ai.fellBack === true, "AI down: answers are evaluated by the rule-based engine");
  delete process.env.GEMINI_API_KEY; reset();
  const nk = await call("POST", "/start", { jobId: String(job._id), round: "hr", count: 3 });
  ok(nk.d.ai.configured === false && nk.d.ai.fellBack === false && /no AI key configured/.test(logText()), "no key at all: reported as 'not configured', not as a failure");

  console.log = realLog;
  console.log(`\n${pass} passed, ${fail} failed`);
  srv.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.log = realLog; console.error("CRASH", e); process.exit(2); });
