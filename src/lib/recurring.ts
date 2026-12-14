export const FREQUENCIES = ["weekly", "monthly", "yearly"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export function isFrequency(v: unknown): v is Frequency {
  return typeof v === "string" && (FREQUENCIES as readonly string[]).includes(v);
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Next occurrence after `date` (YYYY-MM-DD). Monthly/yearly keep the original
 * day of month (`anchorDay`), clamped to the month's length: a rent on the
 * 31st lands on 30 April, then back on 31 May.
 */
export function nextOccurrence(date: string, freq: Frequency, anchorDay: number): string {
  const [y, m, d] = date.split("-").map(Number);
  if (freq === "weekly") {
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
  }
  let ny = y;
  let nm = m + (freq === "monthly" ? 1 : 12);
  while (nm > 12) {
    nm -= 12;
    ny += 1;
  }
  const daysInMonth = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return `${ny}-${pad(nm)}-${pad(Math.min(anchorDay, daysInMonth))}`;
}
