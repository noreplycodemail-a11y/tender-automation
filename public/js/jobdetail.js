(() => {
  const box = document.getElementById("livelog");
  if (!TB.socket || !box) return;
  const id = box.dataset.job;
  TB.socket.on("log", (l) => { if (l.jobId === id) TB.addLog(box, l); });
  TB.socket.on("job", (j) => {
    if (j.id !== id) return;
    const s = document.getElementById("job-status");
    s.textContent = j.status; s.className = "badge b-" + j.status;
    if (j.phase) document.getElementById("job-phase").textContent = j.phase;
    if (["submitted", "filled", "failed", "cancelled"].includes(j.status)) setTimeout(() => location.reload(), 800);
  });
})();
