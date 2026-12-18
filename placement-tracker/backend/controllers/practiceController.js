const mongoose = require("mongoose");

const PracticeSession = require("../models/PracticeSession");
const Job = require("../models/Job");
const Resume = require("../models/Resume");

const { buildQuestions, evaluateQuick, deriveLevel, LEVEL_LABELS } = require("../utils/interviewQuestions");
const { generateQuestions, evaluateAnswer, aiConfigured } = require("../utils/aiInterview");

const ROUNDS = ["technical", "behavioral", "hr", "mixed"];
const LEVELS = ["fresher", "junior", "mid", "senior"];

const isId = (id) => mongoose.Types.ObjectId.isValid(id);

// A double click, a retry or two tabs must not run the same work (and the same AI call) twice.
// While one request for a key is running, identical ones wait for and share its result.
const running = new Map();

const shared = (key, work) => {
    if (running.has(key)) {
        console.log(`[Practice] duplicate request ignored, sharing the running one (${key.split(":")[0]})`);
        return running.get(key);
    }

    const promise = work().finally(() => running.delete(key));

    running.set(key, promise);

    return promise;
};

// Sent to the browser so it can show "AI" or "rule-based fallback" (not stored in the database)
const aiInfo = (result) => ({
    used: Boolean(result),
    model: result?.model || null,
    provider: result?.provider || null,
    configured: aiConfigured(),
    fellBack: !result && aiConfigured()
});

// Never send the hidden scoring keywords to the browser
const toClient = (session) => {
    const s = session.toObject ? session.toObject() : session;

    return {
        ...s,
        questions: s.questions.map(({ keywords, ...q }) => q)
    };
};

// The user's previous finished attempt for the same job and round
const findPrevious = (session) =>
    PracticeSession.findOne({
        user: session.user,
        job: session.job,
        round: session.round,
        status: "completed",
        _id: { $ne: session._id },
        completedAt: { $lt: session.completedAt || new Date() }
    }).sort({ completedAt: -1 }).select("overallScore completedAt");

const owned = async (req) => {
    if (!isId(req.params.id)) return null;

    return PracticeSession.findOne({ _id: req.params.id, user: req.userId });
};

// ---------- start ----------

const startSession = async (req, res, next) => {
    try {
        const { jobId, round } = req.body;

        if (!isId(jobId)) return res.status(400).json({ message: "Choose a job to practice for" });
        if (!ROUNDS.includes(round)) return res.status(400).json({ message: "Choose an interview round" });

        const job = await Job.findOne({ _id: jobId, user: req.userId });

        if (!job) return res.status(404).json({ message: "Job not found" });

        const resume = await Resume.findOne({ user: req.userId });
        const level = LEVELS.includes(req.body.level) ? req.body.level : deriveLevel(job);
        const count = Math.max(3, Math.min(10, parseInt(req.body.count, 10) || 6));

        const payload = await shared(`start:${req.userId}:${job._id}:${round}:${level}:${count}`, async () => {
            const ai = await generateQuestions({ job, resume, round, level, count });
            const questions = ai ? ai.questions : buildQuestions({ job, resume, round, level, count });
            const generatedBy = ai ? "ai" : "template";

            console.log(`[Practice] questions for "${job.role}" (${round}/${level}): ` +
                (ai ? `AI, model ${ai.provider}/${ai.model}` : `rule-based (${aiConfigured() ? "AI unavailable" : "no AI key configured"})`));

            const session = await PracticeSession.create({
                user: req.userId,
                job: job._id,
                company: job.company,
                jobTitle: job.role,
                round,
                level,
                generatedBy,
                questions
            });

            return {
                session: toClient(session),
                levelLabel: LEVEL_LABELS[level],
                personalised: Boolean(resume),
                ai: aiInfo(ai)
            };
        });

        res.status(201).json(payload);
    } catch (error) {
        next(error);
    }
};

// ---------- read ----------

const getSession = async (req, res, next) => {
    try {
        const session = await owned(req);

        if (!session) return res.status(404).json({ message: "Practice session not found" });

        res.json({ session: toClient(session), previous: await findPrevious(session) });
    } catch (error) {
        next(error);
    }
};

// ---------- answer / skip ----------

const answerQuestion = async (req, res, next) => {
    try {
        const session = await owned(req);

        if (!session) return res.status(404).json({ message: "Practice session not found" });
        if (session.status !== "in_progress") return res.status(400).json({ message: "This session is already finished" });

        const index = Number(req.body.index);
        const answer = String(req.body.answer || "").trim();
        const question = session.questions[index];

        if (!Number.isInteger(index) || !question) return res.status(400).json({ message: "Invalid question" });
        if (question.answeredAt || question.skipped) return res.status(400).json({ message: "You already answered this question" });
        if (!answer) return res.status(400).json({ message: "Write an answer first" });
        if (answer.length > 4000) return res.status(400).json({ message: "Answer is too long (max 4000 characters)" });

        const job = await Job.findOne({ _id: session.job, user: req.userId })
            || { company: session.company, role: session.jobTitle, skills: [] };

        const payload = await shared(`answer:${session._id}:${index}`, async () => {
            const ai = await evaluateAnswer({ job, question, answer, level: session.level, round: session.round });
            const feedback = ai ? ai.feedback : evaluateQuick({ question, answer });

            console.log(`[Practice] answer ${index + 1}/${session.questions.length} evaluated by ` +
                (ai ? `AI, model ${ai.provider}/${ai.model}` : `rule-based quick-check (${aiConfigured() ? "AI unavailable or answer too short" : "no AI key configured"})`));

            question.answer = answer;
            question.feedback = feedback;
            question.answeredAt = new Date();
            await session.save();

            return { index, feedback, ai: aiInfo(ai) };
        });

        res.json(payload);
    } catch (error) {
        next(error);
    }
};

const skipQuestion = async (req, res, next) => {
    try {
        const session = await owned(req);

        if (!session) return res.status(404).json({ message: "Practice session not found" });
        if (session.status !== "in_progress") return res.status(400).json({ message: "This session is already finished" });

        const question = session.questions[Number(req.body.index)];

        if (!question) return res.status(400).json({ message: "Invalid question" });
        if (question.answeredAt) return res.status(400).json({ message: "You already answered this question" });

        question.skipped = true;
        await session.save();

        res.json({ message: "Skipped" });
    } catch (error) {
        next(error);
    }
};

// ---------- finish ----------

const mostCommon = (lists, n) => {
    const counts = new Map();

    lists.flat().forEach((item) => counts.set(item, (counts.get(item) || 0) + 1));

    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([item]) => item);
};

const finishSession = async (req, res, next) => {
    try {
        const session = await owned(req);

        if (!session) return res.status(404).json({ message: "Practice session not found" });
        if (session.status === "completed") return res.json({ session: toClient(session), previous: await findPrevious(session) });

        const answered = session.questions.filter((q) => q.feedback && typeof q.feedback.score === "number");

        if (answered.length === 0) {
            return res.status(400).json({ message: "Answer at least one question to finish" });
        }

        const byTopic = new Map();

        for (const q of answered) {
            const t = byTopic.get(q.topic || "General") || { total: 0, count: 0 };

            t.total += q.feedback.score;
            t.count += 1;
            byTopic.set(q.topic || "General", t);
        }

        session.overallScore = Math.round(answered.reduce((n, q) => n + q.feedback.score, 0) / answered.length);
        session.summary = {
            strengths: mostCommon(answered.map((q) => q.feedback.strengths || []), 3),
            improvements: mostCommon(answered.map((q) => q.feedback.improvements || []), 3),
            byTopic: [...byTopic.entries()].map(([topic, t]) => ({
                topic, score: Math.round(t.total / t.count), count: t.count
            }))
        };
        session.status = "completed";
        session.completedAt = new Date();
        await session.save();

        res.json({ session: toClient(session), previous: await findPrevious(session) });
    } catch (error) {
        next(error);
    }
};

const deleteSession = async (req, res, next) => {
    try {
        const session = await owned(req);

        if (!session) return res.status(404).json({ message: "Practice session not found" });

        await session.deleteOne();
        res.json({ message: "Practice session deleted" });
    } catch (error) {
        next(error);
    }
};

// ---------- history + progress ----------

const getProgress = async (req, res, next) => {
    try {
        const filter = { user: req.userId, status: "completed" };

        if (req.query.jobId && isId(req.query.jobId)) filter.job = req.query.jobId;

        const sessions = await PracticeSession.find(filter).sort({ completedAt: 1 }).limit(200);

        const list = sessions.map((s) => ({
            _id: s._id,
            jobId: s.job,
            company: s.company,
            jobTitle: s.jobTitle,
            round: s.round,
            level: s.level,
            overallScore: s.overallScore,
            questionCount: s.questions.length,
            answeredCount: s.questions.filter((q) => q.feedback).length,
            completedAt: s.completedAt
        }));

        const scores = list.map((s) => s.overallScore);
        const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

        // improvement: last vs first attempt of the same job + round (needs 2+), else overall
        const groups = new Map();

        list.forEach((s) => {
            const key = `${s.jobId}:${s.round}`;

            groups.set(key, [...(groups.get(key) || []), s]);
        });

        const deltas = [...groups.values()].filter((g) => g.length >= 2)
            .map((g) => g[g.length - 1].overallScore - g[0].overallScore);

        const improvement = deltas.length
            ? Math.round(deltas.reduce((a, b) => a + b, 0) / deltas.length)
            : (list.length >= 2 ? scores[scores.length - 1] - scores[0] : null);

        const byRound = {};

        ROUNDS.forEach((r) => {
            const rs = list.filter((s) => s.round === r).map((s) => s.overallScore);

            if (rs.length) byRound[r] = { attempts: rs.length, average: avg(rs), latest: rs[rs.length - 1] };
        });

        const topics = new Map();

        sessions.forEach((s) => (s.summary?.byTopic || []).forEach((t) => {
            const cur = topics.get(t.topic) || { total: 0, count: 0 };

            cur.total += t.score * t.count;
            cur.count += t.count;
            topics.set(t.topic, cur);
        }));

        const topicList = [...topics.entries()]
            .map(([topic, t]) => ({ topic, average: Math.round(t.total / t.count), count: t.count }))
            .sort((a, b) => a.average - b.average);

        res.json({
            sessions: list.reverse(),
            stats: {
                attempts: list.length,
                average: avg(scores),
                best: scores.length ? Math.max(...scores) : null,
                latest: list.length ? list[0].overallScore : null,
                improvement,
                byRound,
                weakTopics: topicList.slice(0, 5),
                strongTopics: [...topicList].reverse().filter((t) => t.average >= 70).slice(0, 5)
            }
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    startSession, getSession, answerQuestion, skipQuestion, finishSession, deleteSession, getProgress
};
