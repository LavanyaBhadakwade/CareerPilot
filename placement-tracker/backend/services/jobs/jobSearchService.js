const Job = require("../../models/Job");
const Application = require("../../models/Application");

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const list = (value) =>
    String(value || "").split(",").map((s) => s.trim()).filter(Boolean);

const SNIPPET_LENGTH = 280;

const SORTS = {
    newest: { postedAt: -1, createdAt: -1 },
    salary: { "salary.annualMax": -1, postedAt: -1 },
    company: { company: 1, role: 1 }
};

const buildFilter = (userId, q) => {
    const and = [{ user: userId }];

    // expired jobs are hidden unless asked for
    const status = q.status || "active";

    if (status === "active") and.push({ status: { $ne: "expired" } });
    if (status === "expired") and.push({ status: "expired" });

    // "saved" includes manual and pre-existing jobs (field missing)
    if (q.saved === "true") and.push({ saved: { $ne: false } });
    if (q.saved === "false") and.push({ saved: false });

    // every word must match somewhere (company, role, location, department, skills)
    for (const word of String(q.q || "").trim().split(/\s+/).filter(Boolean).slice(0, 6)) {
        const re = new RegExp(escapeRegex(word), "i");

        and.push({
            $or: [
                { company: re }, { role: re }, { location: re },
                { department: re }, { skills: re }
            ]
        });
    }

    if (q.location) and.push({ location: new RegExp(escapeRegex(q.location), "i") });

    const sources = list(q.source);
    if (sources.length) and.push({ source: { $in: sources } });

    const workplace = list(q.workplaceType);
    if (workplace.length) and.push({ workplaceType: { $in: workplace } });

    const employment = list(q.employmentType);
    if (employment.length) and.push({ employmentType: { $in: employment } });

    const skills = list(q.skills);
    if (skills.length) and.push({ skills: { $all: skills } });

    const days = Number(q.postedWithin);
    if (days > 0) {
        and.push({ postedAt: { $gte: new Date(Date.now() - days * 86400000) } });
    }

    if (q.hasSalary === "true") {
        and.push({ $or: [{ "salary.min": { $gt: 0 } }, { "salary.max": { $gt: 0 } }] });
    }

    const minSalary = Number(q.minSalary);
    if (minSalary > 0) {
        if (q.salaryCurrency) {
            and.push({ "salary.currency": String(q.salaryCurrency).toUpperCase() });
        }

        // Compare yearly amounts when the period is known; when the source gave
        // no period the raw number is compared as-is.
        and.push({
            $or: [
                { "salary.annualMax": { $gte: minSalary } },
                { "salary.annualMax": null, "salary.max": { $gte: minSalary } }
            ]
        });
    }

    return { $and: and };
};

const searchJobs = async (userId, q = {}) => {
    const page = Math.max(1, parseInt(q.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(q.limit, 10) || 20));
    const filter = buildFilter(userId, q);

    const [total, docs] = await Promise.all([
        Job.countDocuments(filter),
        Job.find(filter)
            .sort(SORTS[q.sort] || SORTS.newest)
            .skip((page - 1) * limit)
            .limit(limit)
            .lean()
    ]);

    // which of these already have an application?
    const applications = docs.length
        ? await Application.find({ user: userId, job: { $in: docs.map((d) => d._id) } }).select("job")
        : [];
    const tracked = new Set(applications.map((a) => String(a.job)));

    const jobs = docs.map((doc) => {
        const { description = "", ...rest } = doc;

        return {
            ...rest,
            saved: doc.saved !== false,
            source: doc.source || "manual",
            snippet: description.slice(0, SNIPPET_LENGTH),
            tracked: tracked.has(String(doc._id))
        };
    });

    return { jobs, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
};

module.exports = { searchJobs };
