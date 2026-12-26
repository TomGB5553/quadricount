// ─── Winter (ski) theme ─────────────────────────────────────────────────────
// Set to false to turn the whole theme off at once (snow, mountains, colours,
// snowy buttons, ski banner, ski loading screens) and get the normal design back.
export const WINTER_THEME_ENABLED = true;

// Last day of the theme. It switches itself off the day after.
const WINTER_END = "2027-02-28";

// The ski week: one banner scene per day, first and last days are the drives.
export const SKI_TRIP_START = "2026-12-26";
export const SKI_TRIP_DAYS = 9; // Saturday 26 December → Sunday 3 January

// Everyone gets the French date, so the server and the phone always agree.
export function parisToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
}

export function isWinterSeason(today = parisToday()): boolean {
  return WINTER_THEME_ENABLED && today <= WINTER_END;
}

// 1–9 during the ski week, 0 or less before it, 10 or more after it.
export function skiTripDay(today = parisToday()): number {
  return Math.round((Date.parse(today) - Date.parse(SKI_TRIP_START)) / 86_400_000) + 1;
}

// The calendar date (day of the month) of a trip day, for the piste map.
export function skiTripDate(day: number): number {
  return new Date(Date.parse(SKI_TRIP_START) + (day - 1) * 86_400_000).getUTCDate();
}
