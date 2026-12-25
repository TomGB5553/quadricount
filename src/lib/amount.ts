// Parse an amount the way people actually type it on a phone:
// "12.34", "12,34", "1 000", "1 000,50", "1,000.50", "1.000,50".
// Returns NaN when the text isn't a number.
export function parseAmount(raw: string): number {
  // Drop all spaces (incl. the non-breaking ones French formatting uses) and apostrophes.
  let s = raw.replace(/[\s  ']/g, "");
  if (s === "") return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    // Both present: whichever comes last is the decimal separator.
    if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (lastComma !== -1) {
    s = s.replace(",", ".");
  }
  return Number(s);
}

const OPERATOR = /[+\-−–*×x/÷]/i;

// Does the text contain a calculation ("20+30") rather than a plain amount?
export function isCalculation(raw: string): boolean {
  return OPERATOR.test(raw);
}

// Like parseAmount, but also works out sums typed in the field: "20+30" -> 50,
// "10+5×2" -> 20 (× and ÷ go first). An unfinished "20+" counts as 20, so the
// total stays right while typing. Returns NaN when it can't be worked out.
export function calcAmount(raw: string): number {
  const s = raw.replace(/[−–]/g, "-").replace(/[×x]/gi, "*").replace(/÷/g, "/");
  const parts = s.replace(/[\s+\-*/]+$/, "").split(/([+\-*/])/);
  let sum = 0;
  let term = parseAmount(parts[0]);
  for (let i = 1; i < parts.length; i += 2) {
    const n = parseAmount(parts[i + 1]);
    if (parts[i] === "*") term *= n;
    else if (parts[i] === "/") term /= n;
    else {
      sum += term;
      term = parts[i] === "-" ? -n : n;
    }
  }
  return sum + term;
}

// Amount -> integer minor units (cents). Invalid -> NaN.
export function parseMinor(raw: string): number {
  const n = parseAmount(raw);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

// Phone number pads have no operators, so amount fields have a small + of
// their own. Tapping it again right away switches to −, × then ÷.
const OPERATORS = ["+", "−", "×", "÷"];
export function pressOperator(raw: string): string {
  const typed = raw.replace(/[\s+\-−–*×x/÷]+$/i, "");
  if (!typed) return raw;
  const current = OPERATORS.indexOf(raw.trim().slice(-1)); // -1 = none yet
  return typed + OPERATORS[(current + 1) % OPERATORS.length];
}

// "20+30" -> "50". Plain amounts, and sums that don't give a positive result,
// are left exactly as typed.
export function resolveCalc(raw: string): string {
  if (!isCalculation(raw)) return raw;
  const minor = Math.round(calcAmount(raw) * 100);
  if (!Number.isFinite(minor) || minor <= 0) return raw;
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2);
}

// Today's date as "YYYY-MM-DD" in the user's own time zone (not UTC),
// so an expense added at 00:30 isn't dated yesterday.
export function localToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Same idea for server code, which runs in UTC: use the app's home time zone.
export function serverToday(timeZone = "Europe/Paris"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());
}
