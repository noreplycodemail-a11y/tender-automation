import { chromium } from "playwright";
import { env } from "../config/env.js";
import { HELPER_SRC } from "./pageHelpers.js";
import { watcher } from "./watcher.js";
import { getSettings } from "./settings.service.js";
import { log, setActiveBrowserSession, getActiveBrowserSessionId } from "./logger.service.js";
import { BrowserSession } from "../models/BrowserSession.js";
import { emit } from "./socket.js";

let context = null;

const urlMatches = (url, parts) => parts.every((p) => url.includes(p));

export const isOpen = () => !!context;

export async function open(settings) {
  if (context) return;

  context = await chromium.launchPersistentContext(env.browserProfileDir, {
    headless: env.headless,
    viewport: env.headless ? { width: 1366, height: 850 } : null,
    executablePath: env.browserExecutablePath,
    args: ["--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
  });

  context.on("close", async () => {
    const sessionId = getActiveBrowserSessionId();
    context = null;
    if (sessionId) {
      await log(null, "warn", "Browser closed");
      await BrowserSession.updateOne({ _id: sessionId }, { closedAt: new Date() });
      setActiveBrowserSession(null);
    }
    emit("browser", { open: false });
  });

  const session = await BrowserSession.create({ openedAt: new Date() });
  setActiveBrowserSession(session._id);

  await context.exposeBinding("tbLog", (_, level, message) => log(null, level, message));
  await context.exposeBinding("tbConfig", async () => (await getSettings()).autoFill);
  await context.addInitScript(watcher);
  const track = (p) => p.on("framenavigated", (f) => { if (f === p.mainFrame()) log(null, "info", `Page opened: ${f.url().split("?")[0]}${f.url().includes("#") ? " #" + f.url().split("#")[1] : ""}`); });
  context.pages().forEach(track);
  context.on("page", track);
  await log(null, "success", "Browser opened");

  // Har naye document me helpers inject
  await context.addInitScript({ content: HELPER_SRC });

  const page = context.pages()[0] || (await context.newPage());
  page.goto(settings.portalUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
  emit("browser", { open: true });
}

export async function close() {
  if (!context) return;
  const c = context;
  context = null;
  const sessionId = getActiveBrowserSessionId();
  if (sessionId) {
    await log(null, "warn", "Browser closed");
    await BrowserSession.updateOne({ _id: sessionId }, { closedAt: new Date() });
  }
  setActiveBrowserSession(null);
  await c.close().catch(() => {});
  emit("browser", { open: false });
}

export async function openTab(url) {
  if (!context) throw new Error("Browser band hai");
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded" }).catch(() => {});
  return page;
}

// E-Bidding tab (URL me sabhi ebiddingUrlParts hone chahiye)
export function getEbiddingPage(settings) {
  if (!context) return null;
  return context.pages().find((p) => !p.isClosed() && urlMatches(p.url(), settings.ebiddingUrlParts)) || null;
}

export async function status(settings) {
  if (!context) return { open: false, tabs: [], ebiddingFound: false, sessionId: null };
  const pages = context.pages().filter((p) => !p.isClosed());
  const tabs = [];
  for (const p of pages) tabs.push({ url: p.url(), title: await p.title().catch(() => "") });
  return { open: true, tabs, ebiddingFound: !!getEbiddingPage(settings), sessionId: getActiveBrowserSessionId() };
}
