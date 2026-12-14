const normalize = (value) =>
  String(value || "").replace(/[_\s]+/g, " ").trim().toLowerCase();

export function findPortalDropdownOptions(value, optionTexts) {
  const wanted = normalize(value);
  return optionTexts
    .map((text, index) => ({ text, index, normalized: normalize(text) }))
    .filter(({ normalized }) =>
      normalized === wanted ||
      normalized.startsWith(`${wanted} `) ||
      normalized.endsWith(` ${wanted}`) ||
      normalized.includes(` ${wanted} `)
    );
}
