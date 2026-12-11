import path from "node:path";
import fs from "node:fs/promises";
import { env } from "../config/env.js";
import { sleep } from "../utils/sleep.js";
import { tb, matchArgs } from "./portal.service.js";
import { computeBidAmount, formatAmount, parseNumber, correctAmount } from "./formula.service.js";

export class CancelledError extends Error {}

const rowLocator = (page, rowId) => page.locator(`[id=${JSON.stringify(rowId)}]`);

/**
 * Ek bid job ka poora flow (DB se independent, isliye mock portal pe test ho jata hai).
 *
 *  1. tender row dhundo (unique matchValue se)  -> radio select
 *  2. freight padho -> bid amount calculate
 *  3. bid input editable hone ka wait (slot khula)  -> turant fill (pehle se ready)
 *  4. Save button enable hote hi click (autoSubmit on ho to)
 *
 * reporter: { log(level,msg), phase(text) }   isCancelled(): bool
 */
export async function runJob({ job, settings, page, reporter, isCancelled }) {
  const a = matchArgs(settings, job);
  const check = () => {
    if (isCancelled()) throw new CancelledError("Cancelled");
  };
  const result = {};

  // ---------- 1. TENDER ROW ----------
  reporter.phase("Finding order");
  reporter.log("info", `Looking for order "${job.matchValue}"`);

  const rowDeadline = Date.now() + settings.rowWaitMinutes * 60_000;
  let info;
  let lastNote = 0;
  for (;;) {
    check();
    info = await tb(page, "rowInfo", a);
    if (info.count === 1) break;
    if (info.count > 1) {
      throw new Error(`${info.count} rows match "${job.matchValue}". Pick a unique column.`);
    }
    if (Date.now() > rowDeadline) throw new Error("Order did not appear in the list");
    if (Date.now() - lastNote > 30_000) {
      reporter.log("info", "Order not in the list yet");
      lastNote = Date.now();
    }
    await sleep(settings.rowPollMs);
  }
  result.rowId = info.rowId;
  reporter.log("success", "Order found");

  // ---------- 2. SELECT ROW ----------
  const radio = rowLocator(page, info.rowId).locator(settings.selectors.radio);
  if ((await radio.count()) === 1) {
    if (!(await radio.isChecked())) await radio.check({ force: true });
    reporter.log("info", "Row selected");
  } else {
    reporter.log("warn", "No radio button in this row");
  }

  // ---------- 3. FREIGHT + AMOUNT ----------
  const freightText = info.cells[settings.freightColumnIndex];
  const freightHasDecimal = /\./.test(String(freightText ?? "").trim());
  const freight = freightHasDecimal ? null : parseNumber(freightText);
  result.freight = freight;
  const amount = computeBidAmount(job, freight, settings);
  const amountText = formatAmount(amount);
  result.bidAmount = amount;
  reporter.log(
    "info",
    job.bidMode === "formula"
      ? `Formula bid: ${amountText}`
      : `Bid amount: ${amountText}`
  );

  // ---------- 4. WAIT FOR SLOT ----------
  reporter.phase("Waiting for bidding to open");
  const slotDeadline = Date.now() + settings.slotWaitMinutes * 60_000;
  lastNote = 0;
  for (;;) {
    check();
    try {
      await page.waitForFunction(
        (args) => window.__tb && window.__tb.slotState(args).inputEditable,
        a,
        { polling: 50, timeout: 4000 }
      );
      break;
    } catch (e) {
      if (e.name !== "TimeoutError") {
        await sleep(300); // navigation / reload - dobara try
      }
    }
    if (Date.now() > slotDeadline) throw new Error("Bidding did not open in time");
    if (Date.now() - lastNote > 30_000) {
      reporter.log("info", "Still waiting for bidding to open");
      lastNote = Date.now();
    }
  }
  const slotAt = new Date();
  result.slotDetectedAt = slotAt;
  reporter.log("success", "Bidding is open, filling amount");

  // ---------- 5. FILL ----------
  reporter.phase("Filling amount");
  const fresh = await tb(page, "rowInfo", a); // rowId re-render me badal sakta hai
  const freshRow = rowLocator(page, fresh.rowId || info.rowId);
  // Portal list re-render ho to selection chali jaati hai - dobara pakka karo
  const freshRadio = freshRow.locator(settings.selectors.radio);
  if ((await freshRadio.count()) === 1 && !(await freshRadio.isChecked())) {
    await freshRadio.check({ force: true });
    reporter.log("warn", "Portal reset the selection, selected again");
  }
  const input = freshRow.locator(settings.selectors.bidInput);
  await input.fill(amountText, { timeout: 5000 });
  await input.evaluate((el) => el.blur()).catch(() => {});
  const actual = parseNumber(await input.inputValue());
  if (actual !== amount) throw new Error(`Fill check failed: expected ${amountText}, found ${actual}`);
  result.filledAt = new Date();
  reporter.log("success", `Filled ${amountText} in ${result.filledAt - slotAt} ms`);

  if (!job.autoSubmit) {
    reporter.phase("Filled, press Save yourself");
    reporter.log("warn", "Auto Save is off: press Save on the portal");
    return { ...result, finalStatus: "filled" };
  }

  // ---------- 6. SAVE, read the portal reply, correct and retry ----------
  const msgSel = `${settings.selectors.messages}, .sapMValueStateMessage`;
  let current = amount;
  for (let attempt = 1; ; attempt++) {
    reporter.phase(`Saving (attempt ${attempt})`);
    const before = await tb(page, "readMessages", msgSel);
    let click;
    do {
      check();
      if (Date.now() > slotDeadline) throw new Error("Save button did not become enabled");
      click = await page.evaluate(([x, v]) => window.__tb.waitAndClickSave(x, 4000, v), [a, formatAmount(current)]);
    } while (!click.clicked);
    result.clickedAt = new Date(click.at);
    result.slotToClickMs = result.clickedAt - slotAt;
    reporter.log("info", `Save clicked with ${formatAmount(current)}`);

    let replies = await page.evaluate(([sel, old]) => window.__tb.waitReply(sel, 5000, old), [msgSel, before]);
    if (await tb(page, "closeDialog")) {
      replies = await page.evaluate(([sel, old]) => window.__tb.waitReply(sel, 5000, old), [msgSel, [...before, ...replies]]);
      await tb(page, "closeDialog");
    }
    const text = replies.join(" | ").slice(0, 500);
    result.portalMessage = text;
    result.bidAmount = current;
    if (text) reporter.log("info", `Portal says: ${text}`);

    const isError = /error|invalid|\bnot\b|cannot|can't|should|must|exceed|fail|multiple of/i.test(text);
    if (!isError) {
      // No clear success message means we never resend, to avoid a double bid.
      const finalStatus = /success|saved|submitted|accepted/i.test(text) ? "submitted" : "unverified";
      try {
        const dir = path.join(env.dataDir, "screenshots");
        await fs.mkdir(dir, { recursive: true });
        result.screenshot = `${Date.now()}.png`;
        await page.screenshot({ path: path.join(dir, result.screenshot) });
      } catch (e) {
        reporter.log("warn", `Screenshot failed: ${e.message}`);
      }
      return { ...result, finalStatus };
    }

    const caps = [job.maxBidCap, settings.globalMaxBidCap].filter((c) => c > 0);
    const next = correctAmount(text, current, job.minBid, caps.length ? Math.min(...caps) : 0);
    if (next === null || attempt >= 3) throw new Error(`Portal rejected the bid: ${text}`);
    current = next;
    reporter.log("warn", `Correcting amount to ${formatAmount(current)} and retrying`);
    const row = await tb(page, "rowInfo", a);
    const box = rowLocator(page, row.rowId).locator(settings.selectors.bidInput);
    await box.fill(formatAmount(current));
    await box.evaluate((el) => el.blur());
  }
}
