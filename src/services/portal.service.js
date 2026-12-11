import { HELPER_SRC } from "./pageHelpers.js";
import { sleep } from "../utils/sleep.js";

export async function ensureHelpers(page) {
  await page.evaluate(HELPER_SRC);
}

// window.__tb[fn](arg) ko page me chalata hai (agar page reload se helpers gaye to dobara inject)
export async function tb(page, fn, arg) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await page.evaluate(
        ([f, x]) => (window.__tb ? { ok: true, v: window.__tb[f](x) } : { ok: false }),
        [fn, arg]
      );
      if (r.ok) return r.v;
      await ensureHelpers(page);
    } catch (e) {
      if (attempt === 2) throw e;
      await sleep(300); // navigation beech me aa gayi thi
    }
  }
  throw new Error("Page helpers inject nahi ho paye");
}

export const matchArgs = (settings, job) => ({
  rowSelector: settings.selectors.row,
  matchValue: job.matchValue,
  matchColumn: job.matchColumn ?? null,
  matchType: job.matchType || "exact",
  bidInput: settings.selectors.bidInput,
  saveButton: settings.selectors.saveButton,
});

// Portal ki tender list (admin UI me dikhane ke liye)
export async function scanTenders(page, settings) {
  const a = { rowSelector: settings.selectors.row };
  return { rows: await tb(page, "scanRows", a), headers: await tb(page, "headers", a) };
}

// Settings page ka "Inspect page" (Save button ka selector dhundhne me help)
export async function inspectPage(page) {
  return tb(page, "inspect", null);
}
