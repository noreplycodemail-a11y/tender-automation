import bcrypt from "bcryptjs";
import { Admin } from "../models/Admin.js";
import { env } from "../config/env.js";

// Simple brute-force lock: 5 galat attempt -> 5 min lock (IP wise)
const fails = new Map();
const MAX = 5;
const LOCK_MS = 5 * 60_000;

export async function seedAdmin() {
  if (await Admin.countDocuments()) return;
  const passwordHash = await bcrypt.hash(env.adminPassword, 10);
  await Admin.create({ username: env.adminUsername, passwordHash });
  console.log(`[auth] Admin user created: "${env.adminUsername}"`);
  if (env.adminPassword === "admin123" || env.adminPassword === "change-me-now") {
    console.warn("[auth] WARNING: default admin password use ho raha hai - .env me ADMIN_PASSWORD badlo (pehli run se pehle)");
  }
}

export const showLogin = (req, res) => {
  if (req.session.adminId) return res.redirect("/");
  res.render("login", { layout: false, title: "Login", error: null });
};

export async function doLogin(req, res) {
  const ip = req.ip;
  const rec = fails.get(ip);
  if (rec && rec.count >= MAX && Date.now() - rec.last < LOCK_MS) {
    return res.status(429).render("login", { layout: false, title: "Login", error: "Too many attempts. Try again in 5 minutes." });
  }
  const { username = "", password = "" } = req.body;
  const admin = await Admin.findOne({ username: String(username).trim() });
  const ok = admin && (await bcrypt.compare(String(password), admin.passwordHash));
  if (!ok) {
    fails.set(ip, { count: (rec?.count || 0) + 1, last: Date.now() });
    return res.status(401).render("login", { layout: false, title: "Login", error: "Wrong username or password" });
  }
  fails.delete(ip);
  req.session.regenerate((err) => {
    if (err) throw err;
    req.session.adminId = String(admin._id);
    req.session.adminName = admin.username;
    res.redirect("/");
  });
}

export const doLogout = (req, res) => req.session.destroy(() => res.redirect("/login"));

export async function changePassword(req, res) {
  const { current = "", next = "" } = req.body;
  const admin = await Admin.findById(req.session.adminId);
  if (!admin || !(await bcrypt.compare(current, admin.passwordHash))) {
    req.session.flash = { type: "error", text: "Current password is wrong" };
  } else if (next.length < 8) {
    req.session.flash = { type: "error", text: "New password needs at least 8 characters" };
  } else {
    admin.passwordHash = await bcrypt.hash(next, 10);
    await admin.save();
    req.session.flash = { type: "ok", text: "Password changed" };
  }
  res.redirect("/settings");
}
