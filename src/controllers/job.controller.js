import { BidJob } from "../models/BidJob.js";
import { JobLog } from "../models/JobLog.js";
import { automation } from "../services/automation.service.js";
import { emit } from "../services/socket.js";

const num = (v, fallback = null) => {
  if (v === undefined || v === null || String(v).trim() === "") return fallback;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
const bool = (v) => v === true || v === "true" || v === "on" || v === "1";

// Form (urlencoded) ya JSON dono se job data validate karke clean object banata hai
export function parseJobInput(b) {
  const errors = [];
  const data = {
    name: String(b.name || "").trim(),
    matchValue: String(b.matchValue || "").trim(),
    matchColumn: num(b.matchColumn, null),
    matchType: b.matchType === "contains" ? "contains" : "exact",
    bidMode: b.bidMode === "formula" ? "formula" : "fixed",
    fixedAmount: num(b.fixedAmount, null),
    multiplier: num(b.multiplier, 1),
    addAmount: num(b.addAmount, 0),
    maxBidCap: num(b.maxBidCap, 0),
    minBid: num(b.minBid, 0),
    autoSubmit: bool(b.autoSubmit),
  };
  if (!data.matchValue) errors.push("Tender ka unique data (match value) zaruri hai");
  if (!data.name) data.name = data.matchValue;
  for (const k of ["matchColumn", "fixedAmount", "multiplier", "addAmount", "maxBidCap", "minBid"]) {
    if (Number.isNaN(data[k])) errors.push(`${k} number hona chahiye`);
  }
  if (data.matchColumn !== null && data.matchColumn < 0) errors.push("Column index negative nahi ho sakta");
  if (data.bidMode === "fixed" && !(data.fixedAmount > 0)) errors.push("Fixed mode me bid amount (> 0) do");
  if (data.bidMode === "formula" && !(data.multiplier > 0)) errors.push("Multiplier 0 se bada hona chahiye");
  if (data.maxBidCap < 0) errors.push("Max cap negative nahi ho sakta");
  return { data, errors };
}

export async function list(req, res) {
  const filter = req.query.status ? { status: req.query.status } : {};
  const jobs = await BidJob.find(filter).sort({ createdAt: -1 }).limit(200).lean();
  res.render("jobs/list", { title: "History", jobs, status: req.query.status || "" });
}

export async function createApi(req, res) {
  const { data, errors } = parseJobInput(req.body);
  if (errors.length) return res.status(400).json({ ok: false, error: errors.join(", ") });
  const job = await BidJob.create(data);
  res.json({ ok: true, id: job._id });
}

export async function detail(req, res) {
  const job = await BidJob.findById(req.params.id).lean();
  if (!job) return res.status(404).render("error", { title: "404", message: "Job nahi mila" });
  const logs = await JobLog.find({ job: job._id }).sort({ at: 1 }).limit(1000).lean();
  res.render("jobs/detail", { title: job.name, job, logs });
}

export async function cancel(req, res) {
  const job = await BidJob.findById(req.params.id);
  if (!job) return res.redirect("/jobs");
  if (job.status === "queued") {
    job.status = "cancelled";
    job.phase = "Cancelled";
    job.finishedAt = new Date();
    await job.save();
    emit("job", { id: String(job._id), status: "cancelled", phase: "Cancelled" });
  } else if (job.status === "running") {
    automation.cancelCurrent = true; // execute() isko cancelled mark kar dega
  }
  req.session.flash = { type: "ok", text: "Cancel request ho gayi" };
  res.redirect(`/jobs/${job._id}`);
}

export async function requeue(req, res) {
  const old = await BidJob.findById(req.params.id).lean();
  if (!old) return res.redirect("/jobs");
  const { name, matchValue, matchColumn, matchType, bidMode, fixedAmount, multiplier, addAmount, maxBidCap, minBid, autoSubmit } = old;
  const job = await BidJob.create({ name, matchValue, matchColumn, matchType, bidMode, fixedAmount, multiplier, addAmount, maxBidCap, minBid, autoSubmit });
  req.session.flash = { type: "ok", text: "Job dobara queue me add ho gaya" };
  res.redirect(`/jobs/${job._id}`);
}

export async function remove(req, res) {
  const job = await BidJob.findById(req.params.id);
  if (job && job.status === "running") {
    req.session.flash = { type: "error", text: "Running job delete nahi ho sakta - pehle cancel karo" };
    return res.redirect(`/jobs/${job._id}`);
  }
  if (job) {
    await JobLog.deleteMany({ job: job._id });
    await job.deleteOne();
  }
  req.session.flash = { type: "ok", text: "Job delete ho gaya" };
  res.redirect("/jobs");
}
