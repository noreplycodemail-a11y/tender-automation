import "dotenv/config";
import path from "node:path";

const bool = (v, fallback) =>
  v === undefined || v === "" ? fallback : String(v).toLowerCase() === "true";

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 3000,
  host: process.env.HOST || "127.0.0.1",
  mongoUri: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/tender_automation",
  sessionSecret: process.env.SESSION_SECRET || "dev-secret-change-me",
  adminUsername: process.env.ADMIN_USERNAME || "admin",
  adminPassword: process.env.ADMIN_PASSWORD || "admin123",
  headless: bool(process.env.HEADLESS, false),
  browserProfileDir: path.resolve(process.env.BROWSER_PROFILE_DIR || "./browser-profile"),
  browserExecutablePath: process.env.BROWSER_EXECUTABLE_PATH || undefined,
  // Eye2Serve portal credentials. Values are read only from .env and never stored in source code.
  portalUsername: process.env.PORTAL_USERNAME || "",
  portalPassword: process.env.PORTAL_PASSWORD || "",
  ebiddingShipFromPlant: process.env.EBIDDING_SHIP_FROM_PLANT || "",
  ebiddingDepot: process.env.EBIDDING_DEPOT || "",
  dataDir: path.resolve("./data"),
};
