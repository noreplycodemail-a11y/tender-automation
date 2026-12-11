// Portal ke saare selectors / values yaha hain. Portal badle to sirf Admin > Settings se change karo,
// code change nahi karna padega. Ye defaults aapke POC code se liye gaye hain.
export const defaultSettings = {
  portalUrl: "https://www.eye2serve.com/eye2Serve/index.html",

  // E-Bidding tab pehchanne ke liye: URL me ye saare words hone chahiye
  ebiddingUrlParts: ["zvc_vendor_app", "ebidding"],

  selectors: {
    // Tender list ki rows (POC se)
    row: 'tr[id^="__item7-"][id*="idUtclVCVendorAssignmentTable"]',
    // Row ke andar radio button
    radio: 'input[type="radio"]',
    // Row ke andar bid amount input (POC se)
    bidInput: 'input[id*="idBidAmount"]',
    // Save button (POC me nahi tha! Settings > "Inspect page" se sahi selector dhundo)
    saveButton: 'button:has-text("Save"), [role="button"]:has-text("Save")',
    // Save ke baad portal ka message padhne ke liye (toast / dialog / strip)
    messages: ".sapMMsgToast, .sapMMessageToast, .sapMDialog, .sapMMsgStrip",
  },

  // Row me freight kis column (td index) me hai. POC me 13 tha.
  freightColumnIndex: 13,

  // Kitni der me page check kare (ms). Slot detection requestAnimationFrame se hota hai,
  // ye sirf "row dhundhne" wale loop ke liye hai.
  rowPollMs: 1000,

  // Row/tender list me aane ka max wait (minutes). Job pehle se bana sakte ho.
  rowWaitMinutes: 35,

  // Slot (bid input editable) ka max wait (minutes)
  slotWaitMinutes: 35,

  // Safety: koi bhi bid is amount se upar nahi jayegi (0 = no global cap)
  globalMaxBidCap: 0,
};
