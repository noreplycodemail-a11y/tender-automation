(() => {
  const $ = (id) => document.getElementById(id);
  const say = (message) => TB.addLog($("livelog"), { level: "error", message });
  const openButton = $("open");
  const closeButton = $("close");
  const sessionSelect = $("activity-session");
  const sessionFilter = $("activity-filter-wrap");
  let busy = null;
  let browserOpen = false;
  let activeSessionId = sessionSelect.value || null;

  const ensureSessionOption = (sessionId) => {
    if (!sessionId) return;
    activeSessionId = sessionId;
    let option = [...sessionSelect.options].find((o) => o.value === sessionId);
    if (!option) {
      option = new Option(new Date().toLocaleString("en-IN") + " - Open", sessionId);
      sessionSelect.add(option);
    }
    sessionSelect.value = sessionId;
  };

  const applyButtonState = () => {
    openButton.classList.toggle("btn-loading", busy === "open");
    closeButton.classList.toggle("btn-loading", busy === "close");
    openButton.disabled = busy !== null || browserOpen;
    closeButton.disabled = busy !== null || !browserOpen;
  };

  const setBusy = (action) => {
    busy = action;
    applyButtonState();
  };

  const clearBusy = () => {
    busy = null;
    applyButtonState();
  };

  const loadSessionLogs = (sessionId) => {
    if (!sessionId) {
      $("livelog").replaceChildren();
      return;
    }
    TB.api("GET", "/api/activity?session=" + encodeURIComponent(sessionId)).then((r) => {
      $("livelog").replaceChildren();
      r.logs.forEach((l) => TB.addLog($("livelog"), l));
    }).catch((e) => say(e.message));
  };

  const refresh = () => TB.api("GET", "/api/status").then((s) => {
    $("state").textContent = `Browser: ${s.browser.open ? "open" : "closed"}. E-Bidding page: ${s.browser.ebiddingFound ? "found" : "not found"}.`;
    const wasOpen = browserOpen;
    browserOpen = s.browser.open;
    if (browserOpen && s.browser.sessionId) {
      ensureSessionOption(s.browser.sessionId);
      sessionFilter.hidden = true;
      if (!wasOpen || activeSessionId !== s.browser.sessionId) {
        $("livelog").replaceChildren();
        loadSessionLogs(s.browser.sessionId);
      }
    } else {
      sessionFilter.hidden = false;
      if (wasOpen) {
        activeSessionId = null;
        sessionSelect.value = "";
        $("livelog").replaceChildren();
      }
    }
    applyButtonState();
  }).catch((e) => say(e.message));

  openButton.addEventListener("click", () => {
    setBusy("open");
    TB.api("POST", "/api/browser/open").catch((e) => say(e.message)).finally(() => {
      clearBusy();
      refresh();
    });
  });
  closeButton.addEventListener("click", () => {
    setBusy("close");
    TB.api("POST", "/api/browser/close").catch((e) => say(e.message)).finally(() => {
      clearBusy();
      refresh();
    });
  });

  sessionSelect.addEventListener("change", () => loadSessionLogs(sessionSelect.value));
  if (TB.socket) TB.socket.on("log", (l) => {
    if (browserOpen && activeSessionId === String(l.browserSession || "")) TB.addLog($("livelog"), l);
  });
  if (TB.socket) TB.socket.on("browser", (state) => {
    if (!state.open) {
      $("livelog").replaceChildren();
      sessionFilter.hidden = false;
      sessionSelect.value = "";
      activeSessionId = null;
    }
    refresh();
  });
  refresh();
  setInterval(refresh, 5000);
})();
