export function notFound(req, res) {
  if (req.path.startsWith("/api/")) return res.status(404).json({ ok: false, error: "Not found" });
  res.status(404).render("error", { title: "404", message: "Page nahi mila" });
}

export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  console.error("[error]", err);
  if (req.path.startsWith("/api/")) return res.status(500).json({ ok: false, error: err.message });
  res.status(500).render("error", { title: "Error", message: err.message });
}

// async controller wrapper
export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
