import { BidJob } from "../models/BidJob.js";
import { getSettings } from "../services/settings.service.js";
import * as browser from "../services/browser.service.js";
import { scanTenders, inspectPage } from "../services/portal.service.js";
import { automation } from "../services/automation.service.js";
import { getActiveBrowserSessionId } from "../services/logger.service.js";
import { JobLog } from "../models/JobLog.js";
import { parseRunConfig } from "../utils/runConfig.js";

const ok = (res, extra = {}) => res.json({ ok: true, ...extra });

export async function status(req, res) {
  const settings = await getSettings();
  const counts = Object.fromEntries((await BidJob.aggregate([{ $group: { _id: "$status", n: { $sum: 1 } } }])).map((r) => [r._id, r.n]));
  ok(res, { browser: await browser.status(settings), automation: automation.snapshot(), counts });
}

export async function activity(req, res) {
  const sessionId = String(req.query.session || "");
  if (!sessionId) return ok(res, { logs: [] });
  const activeSessionId = getActiveBrowserSessionId();
  if (activeSessionId && sessionId !== activeSessionId) return ok(res, { logs: [] });
  const filter = { browserSession: sessionId };
  const logs = await JobLog.find(filter).sort({ at: 1 }).limit(1000).lean();
  ok(res, { logs });
}

// export async function openBrowser(req, res) {
//   await browser.open(await getSettings());
//   ok(res);
// }

export async function openBrowser(req, res) {
  const run = parseRunConfig(req.body);
  if (!run) return res.status(400).json({ ok: false, error: "Sabhi fields sahi se bharo" });
  if (browser.isOpen()) return res.status(400).json({ ok: false, error: "Pehle Close browser karo" });
  await browser.open(await getSettings(), run);
  ok(res);
}

export async function closeBrowser(req, res) {
  await automation.stop();
  await browser.close();
  ok(res);
}

export async function startAutomation(req, res) {
  await automation.start();
  ok(res);
}

export async function stopAutomation(req, res) {
  await automation.stop();
  ok(res);
}

function requireEbidding(settings) {
  const page = browser.getEbiddingPage(settings);
  if (!page) throw new Error("E-Bidding page not found. Log in and open it first.");
  return page;
}

export async function scan(req, res) {
  const settings = await getSettings();
  const data = await scanTenders(requireEbidding(settings), settings);
  ok(res, data);
}

export async function inspect(req, res) {
  const settings = await getSettings();
  ok(res, { report: await inspectPage(requireEbidding(settings)) });
}
