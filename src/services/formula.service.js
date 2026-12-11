// Bid amount ka calculation yaha hota hai. Formula final hone par sirf is file me change karna hai.
//
//  fixed   -> admin jo amount de (job.fixedAmount)
//  formula -> 3-digit freight ke liye first digit ka 2x discount rule

const round2 = (n) => Math.round(n * 100) / 100;

export function parseNumber(text) {
  const n = Number(String(text ?? "").replace(/[, ]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function computeThreeDigitFreightBid(freight) {
  if (!Number.isInteger(freight) || freight < 100 || freight > 999) {
    throw new Error("Formula sirf 3-digit whole freight par apply hoti hai");
  }

  const firstDigit = Math.floor(freight / 100);
  const lastTwoDigits = freight % 100;
  const discount = firstDigit * 2 + (lastTwoDigits > 50 ? 1 : 0);
  return freight - discount;
}

export function computeBidAmount(job, freight, settings = {}) {
  let amount;

  if (job.bidMode === "formula") {
    amount = computeThreeDigitFreightBid(freight);
  } else {
    amount = job.fixedAmount;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Bid amount invalid: ${amount}`);
  }
  amount = round2(amount);

  // Safety caps: job cap aur global cap me se jo chhota (non-zero) ho
  const caps = [job.maxBidCap, settings.globalMaxBidCap].filter((c) => c && c > 0);
  if (caps.length) {
    const cap = Math.min(...caps);
    if (amount > cap) throw new Error(`Bid amount ${amount} max cap ${cap} se zyada hai - bid roki gayi`);
  }
  return amount;
}

// Portal input me bhejne ke liye (trailing zero nahi, scientific notation nahi)
export const formatAmount = (n) => String(Number(n.toFixed(2)));

// Reads a portal error and returns a corrected amount, or null if it is not safe to guess.
export function correctAmount(message, amount, min, max) {
  const t = message.toLowerCase().replace(/(\d),(?=\d)/g, "$1");
  const find = (words) => {
    const m = t.match(new RegExp(`(?:${words})\\D*?(\\d+(?:\\.\\d+)?)`));
    return m ? Number(m[1]) : null;
  };
  let next = null, n;
  if ((n = find("multiples? of"))) next = Math.floor(amount / n) * n;
  else if ((n = find("not (?:be )?(?:less|lower) than|greater than or equal to|minimum"))) next = n;
  else if ((n = find("not (?:be )?(?:greater|more|higher) than|(?:cannot|can't|not) exceed|less than or equal to|maximum"))) next = n;
  else if ((n = find("(?:less|lower) than"))) next = n - 1;
  else if ((n = find("(?:greater|more|higher) than"))) next = n + 1;
  if (!(next > 0) || next === amount) return null;
  if (next < amount && !(min > 0 && next >= min)) return null; // never go below the vendor's floor
  if (next > amount && !(max > 0 && next <= max)) return null; // never go above the vendor's cap
  return next;
}
