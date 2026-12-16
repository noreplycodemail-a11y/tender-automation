import { chromium } from "playwright";
import { env } from "../config/env.js";
import { HELPER_SRC } from "./pageHelpers.js";
import { watcher } from "./watcher.js";
import { getSettings } from "./settings.service.js";
import { log, setActiveBrowserSession, getActiveBrowserSessionId } from "./logger.service.js";
import { BrowserSession } from "../models/BrowserSession.js";
import { emit } from "./socket.js";
import { findPortalDropdownOptions } from "../utils/portalDropdown.js";
import { computeThreeDigitFreightBid } from "./formula.service.js";

let context = null;

// Baad me ye values database se aayengi
// const SEARCH_FILTERS = {
//   shipFromPlant: "TANDA CEMENT WORKS",
//   depot: "GORAKHPUR",
// };
// const ALLOWED_SPI = ["1156"];    // jin SPI number pe bid lagani hai, jaise ["1156", "1154"]
// const CLICK_SAVE = true;         // saare amount bharne ke baad Save click karo
// const CONFIRM_SAVE = "No";       // "Do you want to save ?" par: "No" ya "Yes"
// const SEARCH_EVERY_MS = 60_000;  // list aane tak har 1 min Search
// Ye values admin panel se aati hain, sirf memory me rehti hain
let SEARCH_FILTERS, ALLOWED_SPI, DESTINATIONS, QUANTITIES, CLICK_SAVE, CONFIRM_SAVE, SEARCH_EVERY_MS, PORTAL_LOGIN;

const urlMatches = (url, parts) => parts.every((p) => url.includes(p));

export const isOpen = () => !!context;

async function openEbiddingApp(page) {
  // SAP Shell pehle tile grid render karta hai. Sirf visible tile ko select karna
  // zaruri hai, kyunki hidden shell elements mein bhi same label mil sakta hai.
  const exactLabel = page.getByText("E-Bidding", { exact: true }).filter({ visible: true });
  let ebiddingTile = page
    .locator(".sapUshellTile")
    .filter({ has: exactLabel })
    .filter({ visible: true })
    .first();

  await exactLabel.first().waitFor({ state: "visible", timeout: 60000 });
  if (await ebiddingTile.count() === 0) {
    // Theme/FLP version ke hisab se tile class badal sakti hai; exact visible label
    // fallback hai. getByText exact hone se "E-Bidding Clinker" match nahi hota.
    ebiddingTile = exactLabel.first();
  }

  // E-Bidding tile aksar Vendor Collaboration ko ek nayi tab mein kholta hai.
  // Popup aur same-tab navigation dono observe karke aage wahi page control karte hain.
  const appUrl = /zvc_vendor_app\/index\.html#\/ebidding/i;
  let resolveTarget;
  const targetPromise = new Promise((resolve) => { resolveTarget = resolve; });
  const onPopup = (popup) => resolveTarget(popup);
  const onNavigation = (frame) => {
    if (frame === page.mainFrame() && appUrl.test(page.url())) resolveTarget(page);
  };
  page.once("popup", onPopup);
  page.on("framenavigated", onNavigation);
  const timeout = setTimeout(() => resolveTarget(null), 60000);

  let appPage;
  try {
    await ebiddingTile.click({ timeout: 15000 });
    appPage = await targetPromise;
  } finally {
    clearTimeout(timeout);
    page.off("popup", onPopup);
    page.off("framenavigated", onNavigation);
  }
  if (!appPage) throw new Error("E-Bidding tab did not open");

  // Popup ka initial about:blank URL baad mein application route par navigate hota hai.
  await appPage.waitForURL(appUrl, {
    timeout: 60000,
    waitUntil: "domcontentloaded",
  });
  await log(null, "info", "E-Bidding tile clicked");

  await log(null, "success", "E-Bidding page opened");
  // await configureEbiddingSearch(appPage);
  //   waitForListAndProcess(appPage).catch((e) => log(null, "error", `Order processing failed: ${e.message}`));
    if (await configureEbiddingSearch(appPage)) {
    waitForListAndProcess(appPage).catch((e) => log(null, "error", `Order processing failed: ${e.message}`));
  }
  return appPage;
}

// Label ke theek neeche wala dropdown dhundh kar usko mark karta hai
async function findFilterCombobox(page, label) {
  const found = await page.evaluate((wanted) => {
    const visible = (el) => el.getClientRects().length > 0;
    const clean = (s) => (s || "").replace(/\s+/g, " ").replace(/[\s:*]+$/, "").trim().toLowerCase();
    const labelEl = [...document.querySelectorAll("label, bdi, span")]
      .find((el) => visible(el) && clean(el.innerText) === clean(wanted));
    if (!labelEl) return false;
    const l = labelEl.getBoundingClientRect();

    const below = (selector) => [...document.querySelectorAll(selector)]
      .filter(visible)
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.top >= l.bottom - 5 && r.top - l.bottom < 40 && Math.abs(r.left - l.left) < 40)
      .sort((a, b) => a.r.top - b.r.top)[0]?.el;

    const field = below(".sapMComboBoxBase, .sapMSlt") || below('[role="combobox"], input');
    if (!field) return false;
    field.setAttribute("data-tb-filter", wanted);
    return true;
  }, label);

  return found ? page.locator(`[data-tb-filter="${label}"]`) : null;
}

async function selectSearchFilter(page, label, value) {
  await log(null, "info", `Selecting ${label}: ${value}`);

  const field = await findFilterCombobox(page, label);
  if (!field) {
    await log(null, "error", `${label}: dropdown box not found below the label`);
    return false;
  }
  await log(null, "info", `${label}: dropdown found`);

  // Arrow icon pe click; arrow na mile to F4 se list kholo
  const arrow = field.locator(".sapMInputBaseIconContainer, .sapMInputBaseIcon, .sapMSltArrow").first();
  if (await arrow.count()) {
    await arrow.click();
  } else {
    await field.click();
    await field.press("F4");
  }
  await log(null, "info", `${label}: opening list`);

  const options = page.locator('[role="option"]:visible, .sapMPopover li:visible');
  let texts = [];
  let matches = [];
  const deadline = Date.now() + 15000;
  // Options server se der me aa sakte hain, isliye match milne tak check karo
  while (Date.now() < deadline) {
    texts = await options.evaluateAll((els) =>
      els.map((el) => (el.innerText || "").replace(/\s+/g, " ").trim())
    );
    matches = findPortalDropdownOptions(value, texts);
    if (matches.length) break;
    await page.waitForTimeout(250);
  }

  if (matches.length !== 1) {
    await log(null, "error", `${label}: "${value}" matched ${matches.length} options. List: ${texts.join(" | ") || "empty"}`);
    await page.keyboard.press("Escape");
    return false;
  }

  await options.nth(matches[0].index).click();
  await options.first().waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
  await log(null, "success", `${label} set to ${matches[0].text}`);
  return true;
}

async function configureEbiddingSearch(page) {
  try {
    const control = (re) =>
      page.getByRole("button", { name: re })
        .or(page.getByText(re))
        .filter({ visible: true })
        .first();
    const showSearch = control(/Show Search/i);
    const hideSearch = control(/Hide Search/i);

    await log(null, "info", "Waiting for E-Bidding page controls");
    await showSearch.or(hideSearch).first().waitFor({ state: "visible", timeout: 90000 });

    if (await showSearch.isVisible()) {
      await log(null, "info", "Clicking Show Search");
      await showSearch.click();
      await hideSearch.waitFor({ state: "visible", timeout: 15000 });
    }
    await log(null, "success", "Search filters are open");

    await page.getByText(/^Ship From Plant\s*:/i).filter({ visible: true }).first()
      .waitFor({ state: "visible", timeout: 15000 });

    if (!(await selectSearchFilter(page, "Ship From Plant", SEARCH_FILTERS.shipFromPlant))) return false;
    if (!(await selectSearchFilter(page, "Depot", SEARCH_FILTERS.depot))) return false;

    await log(null, "info", "Clicking Search");
    await page.locator("button:visible")
      .filter({ hasText: /^\s*Search\s*$/ })
      .first()
      .click({ timeout: 15000 });
    await log(null, "success", "Search clicked, filters applied");

    // Result aaya ya nahi, ye console me batao
    const rows = page.locator('tr:visible:has(input[id*="idBidAmount"])');
    try {
      await rows.first().waitFor({ state: "visible", timeout: 20000 });
      await log(null, "success", `${await rows.count()} order(s) visible in the list`);
    } catch {
      await log(null, "warn", "No orders showing after Search; check Assigned Date on the portal");
    }
    return true;
  } catch (e) {
    console.error(e); // poora stack terminal me
    await log(null, "error", `E-Bidding search failed: ${e.message}`);
    return false;
  }
}

// Page se saare orders padhta hai
// Page se saare orders padhta hai
// Page se saare orders padhta hai
// function readOrders() {
//   const rows = [...document.querySelectorAll("tr")]
//     .filter((r) => r.getClientRects().length && r.querySelector('input[id*="idBidAmount"]'));
//   if (!rows.length) return [];
//   const heads = [...rows[0].closest("table").querySelectorAll("thead tr > *")]
//     .map((h) => h.innerText.replace(/\s/g, "").toLowerCase());
//   const cell = (row, name) => (row.children[heads.indexOf(name)]?.innerText || "").replace(/\s+/g, " ").trim();
//   return rows.map((r) => {
//     const input = r.querySelector('input[id*="idBidAmount"]');
//     return {
//       orderId: cell(r, "coforderid"),
//       spi: cell(r, "spi").match(/^\d+/)?.[0] || "",
//       freight: cell(r, "freight"), // SPI ke just baad wala Freight column
//       editable: !input.disabled && !input.readOnly, // expire hone par false
//     };
//   });
// }

// const isPending = (o, handled) => o.editable && ALLOWED_SPI.includes(o.spi) && !handled.has(o.orderId);

function readOrders() {
  const rows = [...document.querySelectorAll("tr")]
    .filter((r) => r.getClientRects().length && r.querySelector('input[id*="idBidAmount"]'));
  if (!rows.length) return [];
  const heads = [...rows[0].closest("table").querySelectorAll("thead tr > *")]
    .map((h) => h.innerText.replace(/\s/g, "").toLowerCase());
  const cell = (row, name) => (row.children[heads.indexOf(name)]?.innerText || "").replace(/\s+/g, " ").trim();
  return rows.map((r) => {
    const input = r.querySelector('input[id*="idBidAmount"]');
    return {
      orderId: cell(r, "coforderid"),
      spi: cell(r, "spi").match(/^\d+/)?.[0] || "",
      freight: cell(r, "freight"), // SPI ke just baad wala Freight column
      destination: cell(r, "destination"),
      quantity: Number(cell(r, "orderquantity").replace(/,/g, "")),
      editable: !input.disabled && !input.readOnly, // expire hone par false
    };
  });
}

// Spaces, brackets aur capital letters ignore karke compare karta hai
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

const isPending = (o, handled) =>
  o.editable && !handled.has(o.orderId) &&
  ALLOWED_SPI.includes(o.spi) &&
  DESTINATIONS.includes(norm(o.destination)) &&
  QUANTITIES.includes(o.quantity);

// Popup aaye to message padh kar band karta hai; na aaye to null
// Popup aaye to message padh kar band karta hai; na aaye to null
async function closePopup(page, waitMs) {
  const dialog = page.locator(".sapMDialog:visible").filter({ has: page.locator("button") }).last();
  try {
    await dialog.waitFor({ state: "visible", timeout: waitMs });
  } catch {
    return null;
  }
  const message = (await dialog.innerText()).replace(/\s+/g, " ").trim();
  const isConfirm = /do you want to save/i.test(message);
  const button = isConfirm ? new RegExp(`^${CONFIRM_SAVE}$`, "i") : /^(OK|Close)$/i;
  if (isConfirm) await log(null, "info", `Confirm popup: ${message}`);

  await dialog.getByRole("button", { name: button }).click();
  await dialog.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});

  if (!isConfirm) return message;
  await log(null, "info", `${CONFIRM_SAVE} clicked`);
  // Yes ke baad portal ka result popup aata hai, No ke baad kuch nahi
  return CONFIRM_SAVE === "Yes" ? closePopup(page, 10000) : null;
}

// Matching SPI wale orders ek-ek karke select aur fill karta hai
// Matching SPI wale orders fill karta hai, phir ek baar Save
async function processOrders(page, handled) {
  const rows = page.locator('tr:visible:has(input[id*="idBidAmount"])');
  let filled = 0;

  while (!page.isClosed()) {
    const orders = await page.evaluate(readOrders);
    const order = orders.find((o) => isPending(o, handled));
    if (!order) break;
    if (!order.orderId) {
      await log(null, "error", "COF Order Id column not found");
      return;
    }
    handled.add(order.orderId);

    try {
      if (order.freight.includes(".")) throw new Error(`decimal freight ${order.freight}`);
      const freight = Number(order.freight.replace(/,/g, ""));
      const amount = String(computeThreeDigitFreightBid(freight));

      const row = rows.filter({ hasText: order.orderId }).first();
      const input = row.locator('input[id*="idBidAmount"]');
      await row.locator(".sapMRb, input[type='radio']").first().click();
      await log(null, "info", `Order ${order.orderId} (SPI ${order.spi}) selected`);

      // Pehle se bhara amount overwrite nahi karte
      if (Number((await input.inputValue()).replace(/,/g, "")) !== 0) {
        await log(null, "warn", `Order ${order.orderId}: amount already filled, skipped`);
        continue;
      }
      await input.fill(amount);
      await input.press("Tab");
      await log(null, "info", `Order ${order.orderId}: freight ${freight} -> bid ${amount}`);

      const message = await closePopup(page, 1500);
      if (message) {
        await log(null, "error", `Order ${order.orderId} rejected: ${message}`);
        await input.fill("0");
        await input.press("Tab");
        await closePopup(page, 1000);
      } else {
        filled++;
      }
    } catch (e) {
      await log(null, "error", `Order ${order.orderId} failed: ${e.message}`);
      await closePopup(page, 1000).catch(() => {});
    }
  }
  await log(null, "info", `${filled} order(s) filled`);

  if (!CLICK_SAVE || !filled || page.isClosed()) return;

  try {
    await page.locator("button:visible").filter({ hasText: /^\s*Save\s*$/ }).first()
      .click({ timeout: 10000 });
    await log(null, "info", "Save clicked");
    const result = await closePopup(page, 8000);
    if (result) await log(null, "warn", `Portal reply: ${result}`);
  } catch (e) {
    await log(null, "error", `Save failed: ${e.message}`);
  }
}

// Poora cycle: Search -> list -> fill -> expire -> Search ...
async function waitForListAndProcess(page) {
  const handled = new Set();
  let slotOpen = false;
  let closedSince = 0;
  let lastSearch = Date.now();
  await log(null, "info", "Waiting for order list");

  while (!page.isClosed()) {
    const orders = await page.evaluate(readOrders).catch(() => null);

    if (orders?.some((o) => o.editable)) {
      closedSince = 0;
      if (!slotOpen) {
        slotOpen = true;
        await log(null, "success", "Order list received, auto Search stopped");
        const matched = orders.filter((o) => isPending(o, new Set())).length;
        await log(null, "info", `${matched} of ${orders.length} order(s) match your filters`);
        await page.waitForTimeout(500); // table poori render hone do
        continue;
      }
      if (orders.some((o) => isPending(o, handled))) await processOrders(page, handled);
    } else if (orders && slotOpen) {
      // 3 sec tak band rahe tabhi expire maano (page refresh ke time galti na ho)
      closedSince ||= Date.now();
      if (Date.now() - closedSince >= 3000) {
        slotOpen = false;
        handled.clear();
        lastSearch = 0; // turant Search
        await log(null, "info", "Slot expired, looking for new list");
      }
    } else if (orders && Date.now() - lastSearch >= SEARCH_EVERY_MS) {
      try {
        await page.locator("button:visible").filter({ hasText: /^\s*Search\s*$/ }).first()
          .click({ timeout: 10000 });
        await log(null, "info", "Search clicked");
      } catch (e) {
        await log(null, "warn", `Search click failed: ${e.message}`);
      }
      lastSearch = Date.now();
    }
    await page.waitForTimeout(200);
  }
}

// Browser open hone ke baad Eye2Serve landing page par menu navigation chalata hai.
// Ye existing tender-bidding automation ko touch nahi karta.
async function openVendorLogin(page) {
  try {
    // 1. Landing page load hone ka wait. domcontentloaded se page jaldi milti hai,
    // kyunki Eye2Serve ke baad ke UI resources alag se load ho sakte hain.
    await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});
    await log(null, "info", "Opening Customer Order Fulfillment");

    // Landing page ke menu items <span onclick="submenu()"> ke andar hain aur visible
    // text ke saath ">" bhi render hota hai. Exact text match isliye brittle tha.
    // onclick attribute + partial text use karke actual clickable element ko pakadte hain.
    let customerOrder = page.locator('span[onclick="submenu()"]').filter({
      hasText: "Customer Order Fulfillment",
    }).first();
    if (await customerOrder.count() === 0) {
      customerOrder = page.getByText(/Customer Order Fulfillment/i).first();
    }
    await customerOrder.waitFor({ state: "visible", timeout: 15000 });
    await customerOrder.click();

    // Customer Order Fulfillment click ke baad submenu render hota hai.
    // vendor option milne tak wait karta hai aur phir exact visible "Vendor" click karta hai.
    await log(null, "info", "Customer menu opened; selecting Vendor");
    let vendor = page.locator('span[onclick="vendor()"]').filter({
      hasText: "Vendor",
    }).first();
    if (await vendor.count() === 0) {
      vendor = page.getByText(/^Vendor/i).first();
    }
    await vendor.waitFor({ state: "visible", timeout: 15000 });
    await vendor.click();

    // Vendor par click hone par SAP Fiori login page open hoti hai.
    await page.waitForURL(/rise\.eye2serve\.com.*FioriLaunchpad/i, {
      timeout: 30000,
      waitUntil: "domcontentloaded",
    }).catch(() => {});

    // Persistent browser session me login already ho sakta hai. Is case mein seedha
    // Shell tile automation chalenge; dobara credentials fill/click nahi karenge.
    if (/FioriLaunchpad\.html.*#Shell-home/i.test(page.url()) ||
        await page.getByText("E-Bidding", { exact: true }).count()) {
      await page.waitForURL(/FioriLaunchpad\.html.*#Shell-home/i, {
        timeout: 60000,
        waitUntil: "domcontentloaded",
      });
      await openEbiddingApp(page);
      return;
    }

    // if (!env.portalUsername || !env.portalPassword) {
    //   await log(
    //     null,
    //     "warn",
    //     "PORTAL_USERNAME / PORTAL_PASSWORD .env me set nahi hain; login fields sirf open rahenge"
    //   );
    //   return;
    // }
    

    // Login form ke actual input IDs may change. Password field ko fixed HTML type se
    // aur username ko visible text field/known user attributes se identify karte hain.
    // const passwordInput = page.locator('input[type="password"]:visible').first();
    // await passwordInput.waitFor({ state: "visible", timeout: 30000 });

    // let usernameInput = page.locator(
    //   'input:visible[type="text"][name*="user" i], ' +
    //   'input:visible[type="text"][id*="user" i], ' +
    //   'input:visible[type="text"][placeholder*="user" i], ' +
    //   'input:visible:not([type])[name*="user" i], ' +
    //   'input:visible:not([type])[placeholder*="user" i]'
    // ).first();

    //     await usernameInput.fill(PORTAL_LOGIN.username);
    // await passwordInput.fill(PORTAL_LOGIN.password);

    // if (await usernameInput.count() === 0) {
    //   // Fiori page par generic text input bhi ho sakta hai; password ke alawa
    //   // visible text input ko username fallback ke roop me use karo.
    //   usernameInput = page.locator(
    //     'input:visible[type="text"], input:visible:not([type])'
    //   ).first();
    // }
    // await usernameInput.waitFor({ state: "visible", timeout: 10000 });

    // await usernameInput.fill(env.portalUsername);
    // await passwordInput.fill(env.portalPassword);
    //     if (await usernameInput.count() === 0) {
    //   // Fiori page par generic text input bhi ho sakta hai
    //   usernameInput = page.locator(
    //     'input:visible[type="text"], input:visible:not([type])'
    //   ).first();
    // }
    // await usernameInput.waitFor({ state: "visible", timeout: 10000 });

    // await usernameInput.fill(PORTAL_LOGIN.username);
    // await passwordInput.fill(PORTAL_LOGIN.password);
    // await log(null, "success", "Vendor login User and Password fields filled");

        // Login form ke actual input IDs may change
    const passwordInput = page.locator('input[type="password"]:visible').first();
    await passwordInput.waitFor({ state: "visible", timeout: 30000 });

    let usernameInput = page.locator(
      'input:visible[type="text"][name*="user" i], ' +
      'input:visible[type="text"][id*="user" i], ' +
      'input:visible[type="text"][placeholder*="user" i], ' +
      'input:visible:not([type])[name*="user" i], ' +
      'input:visible:not([type])[placeholder*="user" i]'
    ).first();

    if (await usernameInput.count() === 0) {
      // Fiori page par generic text input bhi ho sakta hai
      usernameInput = page.locator(
        'input:visible[type="text"], input:visible:not([type])'
      ).first();
    }
    await usernameInput.waitFor({ state: "visible", timeout: 10000 });

    await usernameInput.fill(PORTAL_LOGIN.username);
    await passwordInput.fill(PORTAL_LOGIN.password);
    await log(null, "success", "Vendor login User and Password fields filled");

    // 1. Login ke baad credentials submit karna hai. Fixed text-based Log On locator
    // use hua hai taaki page ke internal SAP button ID par dependency na rahe.
    const logOnButton = page.getByText("Log On", { exact: true }).first();
    await logOnButton.waitFor({ state: "visible", timeout: 15000 });
    await logOnButton.click();
    await log(null, "info", "Vendor login submitted");

    // 2. Login successful hone ke baad SAP Fiori Shell open hoti hai.
    // Page URL Shell-home tak pahunchne ka wait karta hai.
    await page.waitForURL(/FioriLaunchpad\.html.*#Shell-home/i, {
      timeout: 60000,
      waitUntil: "domcontentloaded",
    });

    // 3. Login ke baad shell tile click aur E-Bidding route open.
    await openEbiddingApp(page);
  } catch (e) {
    // Flow incomplete ho to browser manually usable rahe; tender automation ko
    // is navigation error se band mat karo.
        // await log(null, "warn", `Vendor login navigation incomplete: ${e.message.split("\n")[0]}`);
    await log(null, "warn", `Vendor login navigation incomplete: ${e.message}`);
  }
}

// export async function open(settings) {
//   if (context) return;
export async function open(settings, run) {
  if (context) return;

  SEARCH_FILTERS = { shipFromPlant: run.shipFromPlant, depot: run.depot };
  ALLOWED_SPI = run.spi;
  DESTINATIONS = run.destinations.map(norm);
  QUANTITIES = run.quantities;
  CLICK_SAVE = run.clickSave === "Yes";
  CONFIRM_SAVE = run.confirmSave;
  SEARCH_EVERY_MS = run.searchMinutes * 60_000;
  PORTAL_LOGIN = { username: run.username, password: run.password };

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
  // await context.exposeBinding("tbConfig", async () => (await getSettings()).autoFill);
    await context.exposeBinding("tbConfig", async () => ({ enabled: false, autoSave: false }));
  await context.addInitScript(watcher);
  const track = (p) => p.on("framenavigated", (f) => { if (f === p.mainFrame()) log(null, "info", `Page opened: ${f.url().split("?")[0]}${f.url().includes("#") ? " #" + f.url().split("#")[1] : ""}`); });
  context.pages().forEach(track);
  context.on("page", track);
  await log(null, "success", "Browser opened");

  // Har naye document me helpers inject
  await context.addInitScript({ content: HELPER_SRC });

    await context.clearCookies(); // purani ID ka login reuse na ho

  const page = context.pages()[0] || (await context.newPage());
  page.goto(settings.portalUrl, { waitUntil: "domcontentloaded" }).catch(() => {});
  // Landing page load hone ke baad hi menu click hona chahiye; wait/navigation
  // openVendorLogin ke andar bounded timeout ke saath handle hota hai.
  await openVendorLogin(page);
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
