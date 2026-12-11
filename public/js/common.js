// Sabhi pages ka common JS (CSP ki wajah se inline script nahi hai)
window.TB = {
  socket: typeof io === "function" ? io() : null,

  async api(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({ ok: false, error: "Invalid response" }));
    if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  },

  addLog(box, { level = "info", message, at }) {
    const d = document.createElement("div");
    d.className = "log l-" + level;
    const t = document.createElement("time");
    t.textContent = new Date(at || Date.now()).toLocaleTimeString("en-IN");
    d.append(t, document.createTextNode(message));
    box.appendChild(d);
    box.scrollTop = box.scrollHeight;
  },
};

// <form data-confirm="..."> -> submit se pehle confirm
document.addEventListener("submit", (e) => {
  const msg = e.target.dataset && e.target.dataset.confirm;
  if (msg && !confirm(msg)) e.preventDefault();
});

// Bid mode select -> fixed/formula fields show/hide
function syncBidMode(select) {
  const form = select.closest("form");
  form.querySelectorAll("[data-show]").forEach((el) => {
    const on = el.dataset.show === select.value;
    el.hidden = !on;
    el.querySelectorAll("input").forEach((i) => (i.disabled = !on));
  });
}
document.querySelectorAll("[data-bidmode]").forEach((s) => {
  syncBidMode(s);
  s.addEventListener("change", () => syncBidMode(s));
});

// Job detail / list pages ka scroll-to-bottom
document.querySelectorAll(".logbox").forEach((b) => (b.scrollTop = b.scrollHeight));
