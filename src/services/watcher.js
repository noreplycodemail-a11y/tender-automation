// Runs inside every portal page: fills Bid Amount and reports portal activity.
export function watcher() {
  if (window.__watch) return;
  window.__watch = true;
  let cfg = null, rowCount = 0, queued = false;
  const seen = new Set();
  const log = (message, level = "info") => window.tbLog?.(level, message);
  const text = (el) => (el?.innerText || "").replace(/\s+/g, " ").trim();
  const num = (s) => Number(String(s).replace(/[,\s]/g, ""));
  const shown = (el) => el.getClientRects().length > 0;
  const rows = () => [...document.querySelectorAll('tr[id*="idUtclVCVendorAssignmentTable"]')]
    .filter((r) => r.querySelector('input[id*="idBidAmount"]'));

  function fill() {
    queued = false;
    const list = rows();
    if (list.length !== rowCount) log(`Order list shows ${(rowCount = list.length)} order(s)`);
    if (!cfg?.enabled || !list.length) return;
    const heads = [...list[0].closest("table").querySelectorAll("thead tr > *")].map((h) => text(h).replace(/\s/g, "").toLowerCase());
    const col = heads.indexOf("freight(weighted)");
    if (col < 0) return once("Freight (Weighted) column not found, nothing filled", "error");
    const t0 = performance.now();
    const done = [];
    for (const row of list) {
      const selected = row.querySelector('input[type="radio"]:checked') ||
        (row.getAttribute("aria-selected") === "true" ? row : null);
      if (!selected) continue;
      const input = row.querySelector('input[id*="idBidAmount"]');
      // Only empty or 0 boxes: an amount typed by the vendor is never overwritten.
      if (input.disabled || input.readOnly || !shown(input) || num(input.value) !== 0) continue;
      const freightText = text(row.children[col]);
      if (freightText.includes(".")) {
        once("Freight is decimal, 3-digit whole freight formula not applied", "warn");
        continue;
      }
      const freight = num(freightText);
      if (!Number.isInteger(freight) || freight < 100 || freight > 999) {
        once("Freight is not a 3-digit whole number, bid not filled", "warn");
        continue;
      }
      const firstDigit = Math.floor(freight / 100);
      const lastTwoDigits = freight % 100;
      const discount = firstDigit * 2 + (lastTwoDigits > 50 ? 1 : 0);
      const amount = String(freight - discount);
      input.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, amount);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.blur();
      done.push(`${text(row).match(/\d{8,}\s+\d{8,}/)?.[0] || "order"}: ${freight} -> ${amount}`);
    }
    if (!done.length) return;
    log(`Filled ${done.length} order(s) in ${Math.round(performance.now() - t0)} ms. ${done.join("; ")}`, "success");
    if (cfg.autoSave) setTimeout(() => {
      const save = [...document.querySelectorAll("button")].find((b) => text(b) === "Save" && shown(b) && !b.disabled);
      if (save) save.click();
      else log("Save button not available, press it yourself", "error");
    }, 50);
  }
  function once(message, level) {
    if (!seen.has(message)) { seen.add(message); log(message, level); }
  }
  const schedule = () => { if (!queued) { queued = true; queueMicrotask(fill); } };
  new MutationObserver(schedule).observe(document, { subtree: true, childList: true, attributes: true });

  let shownNow = new Set();
  setInterval(async () => {
    cfg = (await window.tbConfig?.()) || cfg;
    schedule();
    const now = new Set([...document.querySelectorAll(".sapMMessageToast, .sapMDialog, .sapMMsgStrip")].filter(shown).map(text).filter(Boolean));
    for (const m of now) if (!shownNow.has(m)) log(`Portal message: ${m.slice(0, 300)}`, "warn");
    shownNow = now;
  }, 300);

  const onEbidding = () => location.href.includes("ebidding");
  document.addEventListener("click", (e) => {
    if (!onEbidding()) return; // login pages are never recorded
    const el = e.target.closest('button, [role="button"], [role="radio"], .sapMRb, li');
    if (!el) return;
    const row = el.closest("tr");
    log(`Clicked: ${row && rows().includes(row) ? "order " + text(row).slice(0, 60) : text(el).slice(0, 60) || el.title || "icon"}`);
  }, true);
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (onEbidding() && e.isTrusted && el.tagName === "INPUT" && el.type !== "password") log(`Changed a field to "${el.value.slice(0, 60)}"`);
  }, true);
}
