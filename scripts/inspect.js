// Terminal se DOM inspect (aapka purana inspect.js, ab settings/selector se connected).
// Zyada tar kaam ab Admin > Settings > "Inspect page" se ho jata hai.
import { chromium } from "playwright";
import readline from "node:readline/promises";
import fs from "node:fs/promises";
import { env } from "../src/config/env.js";
import { defaultSettings } from "../src/config/defaultSettings.js";
import { HELPER_SRC } from "../src/services/pageHelpers.js";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const context = await chromium.launchPersistentContext(env.browserProfileDir, { headless: false, viewport: null, executablePath: env.browserExecutablePath });
await context.addInitScript({ content: HELPER_SRC });
try {
  const page = context.pages()[0] || (await context.newPage());
  await page.goto(defaultSettings.portalUrl, { waitUntil: "domcontentloaded" });
  await rl.question("Login karke E-Bidding list kholo, phir ENTER: ");
  const target = context.pages().find((p) => defaultSettings.ebiddingUrlParts.every((x) => p.url().includes(x)));
  if (!target) throw new Error("E-Bidding page nahi mila");
  await target.evaluate(HELPER_SRC);
  const report = await target.evaluate(() => window.__tb.inspect());
  await fs.writeFile("data/dom-analysis.json", JSON.stringify(report, null, 2));
  console.log("Saved data/dom-analysis.json");
} finally {
  rl.close();
  await context.close();
}
