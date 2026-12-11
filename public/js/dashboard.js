(() => {
  const $ = (id) => document.getElementById(id);
  const say = (message) => TB.addLog($("livelog"), { level: "error", message });
  const refresh = () => TB.api("GET", "/api/status").then((s) => {
    $("state").textContent = `Browser: ${s.browser.open ? "open" : "closed"}. E-Bidding page: ${s.browser.ebiddingFound ? "found" : "not found"}.`;
  }).catch((e) => say(e.message));
  for (const id of ["open", "close"]) {
    $(id).addEventListener("click", () => TB.api("POST", `/api/browser/${id}`).catch((e) => say(e.message)).then(refresh));
  }
  if (TB.socket) TB.socket.on("log", (l) => TB.addLog($("livelog"), l));
  refresh();
  setInterval(refresh, 5000);
})();
