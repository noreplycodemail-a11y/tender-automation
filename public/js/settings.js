(() => {
  const out = document.getElementById("inspect-out");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  document.getElementById("btn-inspect").addEventListener("click", async () => {
    out.textContent = "Inspecting...";
    try {
      const { report } = await TB.api("GET", "/api/portal/inspect");
      const rows = report.buttons.map((b, i) =>
        `<tr data-i="${i}"><td>${esc(b.text) || "<i>(no text)</i>"}</td><td><code>${esc(b.id)}</code></td><td>${b.enabled ? "enabled" : "disabled"}</td></tr>`).join("");
      out.innerHTML = `<p class="muted small">${esc(report.title)} — ${report.buttons.length} visible buttons. Row par click = selector set.</p>
        <div class="table-wrap"><table class="insp-table"><thead><tr><th>Text</th><th>ID</th><th>State</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      out.querySelectorAll("tbody tr").forEach((tr) => tr.addEventListener("click", () => {
        const b = report.buttons[Number(tr.dataset.i)];
        document.getElementById("sel-save").value = b.id
          ? `[id="${b.id}"]`
          : `button:text-is("${(b.text || "").replace(/"/g, "")}")`;
        document.getElementById("sel-save").focus();
      }));
    } catch (e) {
      out.innerHTML = `<div class="flash flash-error">${esc(e.message)}</div>`;
    }
  });
})();
