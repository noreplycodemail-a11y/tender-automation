import { Router } from "express";
import path from "node:path";
import express from "express";
import { requirePage, requireApi } from "../middleware/auth.js";
import { wrap } from "../middleware/errorHandler.js";
import { env } from "../config/env.js";
import * as auth from "../controllers/auth.controller.js";
import * as jobs from "../controllers/job.controller.js";
import * as settings from "../controllers/settings.controller.js";
import * as api from "../controllers/api.controller.js";

import { JobLog } from "../models/JobLog.js";
import { getSettings, updateSettings } from "../services/settings.service.js";
import { log } from "../services/logger.service.js";

const r = Router();

// ---- Auth ----
r.get("/login", auth.showLogin);
r.post("/login", wrap(auth.doLogin));
r.post("/logout", auth.doLogout);

// ---- Admin pages ----
const recent = (n) => JobLog.find().sort({ at: -1 }).limit(n).lean();
r.get("/", requirePage, wrap(async (req, res) =>
  res.render("dashboard", { title: "Bidding", cfg: (await getSettings()).autoFill, logs: (await recent(200)).reverse() })));
r.post("/autofill", requirePage, wrap(async (req, res) => {
  const b = req.body;
  const add = Number(b.add);
  if (b.add === "" || !Number.isFinite(add)) req.session.flash = { type: "error", text: "Enter a number to add" };
  else {
    await updateSettings({ autoFill: { enabled: !!b.enabled, add, mode: b.mode === "selected" ? "selected" : "all", autoSave: !!b.autoSave } });
    await log(null, "info", `Settings: auto fill ${b.enabled ? "on" : "off"}, freight + ${add}, ${b.mode} rows, auto Save ${b.autoSave ? "on" : "off"}`);
    req.session.flash = { type: "ok", text: "Applied" };
  }
  res.redirect("/");
}));
r.get("/history", requirePage, wrap(async (req, res) => res.render("history", { title: "History", logs: await recent(1000),
  runs: await JobLog.countDocuments({ message: /^Filled / }) })));

r.get("/jobs", requirePage, wrap(jobs.list));
r.get("/jobs/:id", requirePage, wrap(jobs.detail));
r.post("/jobs/:id/cancel", requirePage, wrap(jobs.cancel));
r.post("/jobs/:id/requeue", requirePage, wrap(jobs.requeue));
r.post("/jobs/:id/delete", requirePage, wrap(jobs.remove));

r.get("/settings", requirePage, wrap(settings.show));
r.post("/settings", requirePage, wrap(settings.save));
r.post("/settings/reset", requirePage, wrap(settings.reset));
r.post("/settings/password", requirePage, wrap(auth.changePassword));

// Screenshots (login ke baad hi)
r.use("/screenshots", requirePage, express.static(path.join(env.dataDir, "screenshots")));

// ---- JSON API ----
r.get("/api/status", requireApi, wrap(api.status));
r.post("/api/browser/open", requireApi, wrap(api.openBrowser));
r.post("/api/browser/close", requireApi, wrap(api.closeBrowser));
r.post("/api/automation/start", requireApi, wrap(api.startAutomation));
r.post("/api/automation/stop", requireApi, wrap(api.stopAutomation));
r.get("/api/tenders/scan", requireApi, wrap(api.scan));
r.get("/api/portal/inspect", requireApi, wrap(api.inspect));
r.post("/api/jobs", requireApi, wrap(jobs.createApi));

export default r;
