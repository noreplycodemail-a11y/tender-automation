export function requirePage(req, res, next) {
  if (req.session?.adminId) return next();
  res.redirect("/login");
}

export function requireApi(req, res, next) {
  if (req.session?.adminId) return next();
  res.status(401).json({ ok: false, error: "Login required" });
}

// req.session.flash ko ek baar dikhane ke liye
export function flash(req, res, next) {
  res.locals.flash = req.session?.flash || null;
  if (req.session) delete req.session.flash;
  res.locals.admin = req.session?.adminName || null;
  next();
}
