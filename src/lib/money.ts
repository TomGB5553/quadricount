// Amounts are stored as integer minor units (cents). Format for display.
// The locale is fixed (not the browser's) so the server-rendered HTML and the
// browser produce exactly the same text — otherwise React reports a hydration error.
export function formatMoney(
  minorUnits: number,
  currency: string,
  locale = "fr-FR",
): string {
  const value = minorUnits / 100;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).format(value);
  } catch {
    // Unknown currency code — fall back to a plain number + code.
    return `${value.toFixed(2)} ${currency}`;
  }
}

// The same text as formatMoney, cut in three so the cents can be styled apart:
// "87" + ",35" + " €". Round amounts have no cents ("40" + "" + " €").
// Never rounds: only a ",00" is dropped.
export function splitMoney(
  minorUnits: number,
  currency: string,
  locale = "fr-FR",
): { before: string; cents: string; after: string } {
  let parts: Intl.NumberFormatPart[];
  try {
    parts = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).formatToParts(minorUnits / 100);
  } catch {
    // Unknown currency code: same fallback as formatMoney.
    return { before: formatMoney(minorUnits, currency, locale), cents: "", after: "" };
  }
  const join = (list: Intl.NumberFormatPart[]) => list.map((p) => p.value).join("");
  const at = parts.findIndex((p) => p.type === "decimal");
  if (at === -1) return { before: join(parts), cents: "", after: "" };
  const isRound = /^0+$/.test(parts[at + 1].value);
  return {
    before: join(parts.slice(0, at)),
    cents: isRound ? "" : join(parts.slice(at, at + 2)),
    after: join(parts.slice(at + 2)),
  };
}

// Plain-text version for small captions: "40 €", "87,35 €".
export function formatMoneyShort(minorUnits: number, currency: string): string {
  const { before, cents, after } = splitMoney(minorUnits, currency);
  return before + cents + after;
}
