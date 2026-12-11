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
import { BrowserSession } from "../models/BrowserSession.js";
import { getSettings, updateSettings } from "../services/settings.service.js";
import { log } from "../services/logger.service.js";
import { getActiveBrowserSessionId } from "../services/logger.service.js";

const r = Router();

// ---- Auth ----
r.get("/login", auth.showLogin);
r.post("/login", wrap(auth.doLogin));
r.post("/logout", auth.doLogout);

// ---- Admin pages ----
const recent = (n) => JobLog.find().sort({ at: -1 }).limit(n).lean();
r.get("/", requirePage, wrap(async (req, res) => {
  const settings = await getSettings();
  const sessionId = getActiveBrowserSessionId();
  const sessions = await BrowserSession.find().sort({ openedAt: -1 }).limit(500).lean();
  const logs = sessionId
    ? await JobLog.find({ browserSession: sessionId }).sort({ at: 1 }).limit(200).lean()
    : [];
  res.render("dashboard", { title: "Bidding", cfg: settings.autoFill, logs, sessions, activeSessionId: sessionId });
}));
r.post("/autofill", requirePage, wrap(async (req, res) => {
  const b = req.body;
  const current = await getSettings();
  await updateSettings({
    autoFill: {
      enabled: !!b.enabled,
      add: current.autoFill?.add ?? 0,
      mode: "selected",
      autoSave: !!b.autoSave,
    },
  });
  await log(null, "info", `Settings: auto fill ${b.enabled ? "on" : "off"}, selected order, fixed 3-digit freight formula, auto Save ${b.autoSave ? "on" : "off"}`);
  req.session.flash = { type: "ok", text: "Applied" };
  res.redirect("/");
}));
r.get("/history", requirePage, wrap(async (req, res) => {
  const selectedDate = String(req.query.date || "");
  const selectedSession = String(req.query.session || "");
  let sessionFilter = {};
  if (selectedDate) {
    const start = new Date(`${selectedDate}T00:00:00`);
    if (!Number.isNaN(start.getTime())) {
      const end = new Date(start);
      end.setDate(end.getDate() + 1);
      sessionFilter.openedAt = { $gte: start, $lt: end };
    }
  }
  const sessions = await BrowserSession.find(sessionFilter).sort({ openedAt: -1 }).limit(500).lean();
  let filter = {};
  if (selectedSession) {
    filter.browserSession = selectedSession;
  } else if (selectedDate && Object.keys(sessionFilter).length) {
    filter.browserSession = { $in: sessions.map((s) => s._id) };
  }
  const logs = await JobLog.find(filter).sort({ at: -1 }).limit(1000).lean();
  const runs = await JobLog.countDocuments({ ...filter, message: /^Filled / });
  res.render("history", {
    title: "History",
    logs,
    runs,
    sessions,
    selectedSession,
    selectedDate,
  });
}));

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
r.get("/api/activity", requireApi, wrap(api.activity));
r.post("/api/automation/start", requireApi, wrap(api.startAutomation));
r.post("/api/automation/stop", requireApi, wrap(api.stopAutomation));
r.get("/api/tenders/scan", requireApi, wrap(api.scan));
r.get("/api/portal/inspect", requireApi, wrap(api.inspect));
r.post("/api/jobs", requireApi, wrap(jobs.createApi));

export default r;
