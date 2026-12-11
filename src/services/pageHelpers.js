// Ye code portal ke PAGE ke andar chalta hai (window.__tb). Isse tender row dhundhna, slot state check
// karna aur Save click karna Node <-> browser round trip ke bina, milliseconds me ho jata hai.
// Har naye page-load pe browser context.addInitScript se auto inject hota hai.
export const HELPER_SRC = `(() => {
  if (window.__tb) return;

  const norm = (s) => (s || "").replace(/\\s+/g, " ").trim().toLowerCase();

  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const st = getComputedStyle(el);
    return el.getClientRects().length > 0 && st.visibility !== "hidden" && st.display !== "none";
  };

  const editable = (el) => visible(el) && !el.disabled && !el.readOnly;

  const enabled = (el) => {
    if (!el || el.disabled) return false;
    if (el.getAttribute("aria-disabled") === "true") return false;
    if (el.closest('.sapMBtnDisabled, [aria-disabled="true"], [disabled]')) return false;
    return true;
  };

  // CSS selector + Playwright jaisa :has-text("..") / :text-is("..") support (comma se multiple)
  const queryAll = (selector) => {
    const out = [];
    for (const part of String(selector || "").split(",")) {
      const p = part.trim();
      if (!p) continue;
      const m = p.match(/^(.*?):(has-text|text-is)\\(\\s*["'](.*)["']\\s*\\)\\s*$/);
      try {
        if (m) {
          const base = m[1].trim() || "*";
          const needle = norm(m[3]);
          document.querySelectorAll(base).forEach((el) => {
            const t = norm(el.innerText || el.textContent);
            if (m[2] === "text-is" ? t === needle : t.includes(needle)) out.push(el);
          });
        } else {
          document.querySelectorAll(p).forEach((el) => out.push(el));
        }
      } catch (e) { /* invalid selector part -> ignore */ }
    }
    return out;
  };

  const cellTexts = (row) =>
    [...row.querySelectorAll("td")].map((c) => (c.innerText || "").trim().replace(/\\s+/g, " "));

  const findRows = (a) => {
    const needle = norm(a.matchValue);
    if (!needle) return [];
    const test = (cell) => {
      const t = norm(cell && cell.innerText);
      return a.matchType === "contains" ? t.includes(needle) : t === needle;
    };
    return [...document.querySelectorAll(a.rowSelector)].filter((row) => {
      const cells = [...row.querySelectorAll("td")];
      if (a.matchColumn !== null && a.matchColumn !== undefined) return test(cells[a.matchColumn]);
      return cells.some(test);
    });
  };

  const setNative = (el, v) => {
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    d.set.call(el, String(v));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };

  window.__tb = {
    ready: true,

    scanRows(a) {
      return [...document.querySelectorAll(a.rowSelector)].map((row) => ({
        rowId: row.id,
        cells: cellTexts(row),
        hasRadio: !!row.querySelector('input[type="radio"]'),
      }));
    },

    rowInfo(a) {
      const rows = findRows(a);
      return {
        count: rows.length,
        rowId: rows[0] ? rows[0].id : null,
        cells: rows[0] ? cellTexts(rows[0]) : [],
      };
    },

    slotState(a) {
      const rows = findRows(a);
      if (rows.length !== 1) return { count: rows.length };
      const input = rows[0].querySelector(a.bidInput);
      const save = queryAll(a.saveButton).find(visible);
      return {
        count: 1,
        rowId: rows[0].id,
        hasInput: !!input,
        inputEditable: editable(input),
        hasSave: !!save,
        saveEnabled: !!save && enabled(save),
      };
    },

    // Save button enable hote hi (value verify karke) click. Timeout pe clicked:false.
    waitAndClickSave(a, timeoutMs, expected) {
      return new Promise((resolve) => {
        const t0 = performance.now();
        let done = false;
        const finish = (r) => { if (done) return; done = true; obs.disconnect(); clearInterval(iv); resolve(r); };
        const tick = () => {
          if (done) return;
          const save = queryAll(a.saveButton).find(visible);
          if (save && enabled(save)) {
            const rows = findRows(a);
            const input = rows.length === 1 ? rows[0].querySelector(a.bidInput) : null;
            let valueFixed = false;
            if (input && expected !== null && expected !== undefined &&
                String(input.value).replace(/,/g, "") !== String(expected)) {
              setNative(input, expected);
              valueFixed = true;
            }
            save.click();
            return finish({ clicked: true, valueFixed, at: Date.now(), inputValue: input ? input.value : null });
          }
          if (performance.now() - t0 > timeoutMs) finish({ clicked: false, timeout: true, hasSave: !!save });
        };
        const obs = new MutationObserver(tick);
        obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
        const iv = setInterval(tick, 20);
        tick();
      });
    },

    waitReply(selector, ms, before) {
      return new Promise((resolve) => {
        const t0 = performance.now();
        const iv = setInterval(() => {
          const fresh = this.readMessages(selector).filter((m) => !before.includes(m));
          if (fresh.length || performance.now() - t0 > ms) { clearInterval(iv); resolve(fresh); }
        }, 20);
      });
    },

    closeDialog() {
      const d = [...document.querySelectorAll(".sapMDialog")].find(visible);
      if (!d) return false;
      const asks = /are you sure|do you want/i.test(d.innerText);
      const ok = asks ? /^(yes|ok|submit|confirm)$/i : /^(ok|close)$/i;
      const b = [...d.querySelectorAll("button")].find((x) => ok.test(x.innerText.trim()));
      if (b) b.click();
      return !!b && asks;
    },

    headers(a) {
      const row = document.querySelector(a.rowSelector);
      const table = row && row.closest("table");
      return table ? [...table.querySelectorAll("thead tr > *")].map((c) => c.innerText.trim().replace(/\\s+/g, " ")) : [];
    },

    readMessages(selector) {
      return queryAll(selector).filter(visible).map((e) => (e.innerText || "").trim()).filter(Boolean);
    },

    // Admin > Settings > "Inspect page" ke liye (aapke inspect.js jaisa)
    inspect() {
      const d = (el) => ({
        tag: el.tagName,
        id: el.id || null,
        text: (el.innerText || el.value || "").trim().replace(/\\s+/g, " ").slice(0, 80),
        class: typeof el.className === "string" ? el.className.slice(0, 120) : "",
        enabled: enabled(el),
        visible: visible(el),
      });
      return {
        url: location.href,
        title: document.title,
        buttons: [...document.querySelectorAll('button, [role="button"]')].filter(visible).slice(0, 80).map(d),
        inputs: [...document.querySelectorAll("input")].slice(0, 80).map((e) => ({
          ...d(e), type: e.type, value: e.value, disabled: e.disabled, readOnly: e.readOnly,
        })),
        rowCount: document.querySelectorAll("tr").length,
      };
    },
  };
})();`;
