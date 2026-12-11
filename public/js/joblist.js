(() => {
  if (!TB.socket) return;
  TB.socket.on("job", (j) => {
    const el = document.querySelector(`[data-job-status="${j.id}"]`);
    if (el) { el.textContent = j.status; el.className = "badge b-" + j.status; }
  });
})();
