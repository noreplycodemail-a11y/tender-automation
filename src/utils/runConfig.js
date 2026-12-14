export function parseRunConfig(body = {}) {
  const text = (v) => String(v ?? "").trim();
  const run = {
    username: text(body.username),
    password: String(body.password ?? ""),
    shipFromPlant: text(body.shipFromPlant),
    depot: text(body.depot),
    spi: text(body.spi).split(",").map((s) => s.trim()).filter(Boolean),
    clickSave: body.clickSave,
    confirmSave: body.confirmSave,
    searchMinutes: Number(body.searchMinutes),
  };

  const valid =
    run.username && run.password && run.shipFromPlant && run.depot &&
    run.spi.length && run.spi.every((s) => /^\d+$/.test(s)) &&
    ["Yes", "No"].includes(run.clickSave) &&
    ["Yes", "No"].includes(run.confirmSave) &&
    [1, 2, 5, 10, 15, 30].includes(run.searchMinutes);

  return valid ? run : null;
}