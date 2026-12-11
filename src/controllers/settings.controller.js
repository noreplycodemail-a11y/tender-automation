import { getSettings, updateSettings, resetSettings } from "../services/settings.service.js";

const n = (v, d) => (v === undefined || v === "" || !Number.isFinite(Number(v)) ? d : Number(v));

export async function show(req, res) {
  res.render("settings", { title: "Settings", settings: await getSettings() });
}

export async function save(req, res) {
  const b = req.body;
  await updateSettings({
    portalUrl: String(b.portalUrl || "").trim(),
    ebiddingUrlParts: String(b.ebiddingUrlParts || "").split(",").map((s) => s.trim()).filter(Boolean),
    selectors: {
      row: String(b.sel_row || "").trim(),
      radio: String(b.sel_radio || "").trim(),
      bidInput: String(b.sel_bidInput || "").trim(),
      saveButton: String(b.sel_saveButton || "").trim(),
      messages: String(b.sel_messages || "").trim(),
    },
    freightColumnIndex: n(b.freightColumnIndex, 13),
    rowPollMs: Math.max(200, n(b.rowPollMs, 1000)),
    rowWaitMinutes: Math.max(1, n(b.rowWaitMinutes, 35)),
    slotWaitMinutes: Math.max(1, n(b.slotWaitMinutes, 35)),
    globalMaxBidCap: Math.max(0, n(b.globalMaxBidCap, 0)),
  });
  req.session.flash = { type: "ok", text: "Settings saved" };
  res.redirect("/settings");
}

export async function reset(req, res) {
  await resetSettings();
  req.session.flash = { type: "ok", text: "Settings reset" };
  res.redirect("/settings");
}
