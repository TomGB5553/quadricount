// ─── Holiday (Christmas) theme switch ───────────────────────────────────────
// Set to false to turn the whole Christmas theme off at once (snow, festive
// background, snowy buttons, gingerbread home button, bauble card, Santa
// Jean Claude). Everything goes back to the normal design; nothing else to undo.
export const HOLIDAY_THEME_ENABLED = true;

// When enabled, the theme only shows 1 December → 1 January (inclusive), in the
// viewer's local time. ?season=on previews it any day, ?season=off hides it.
export function isHolidaySeason(now = new Date()): boolean {
  const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("season") : null;
  if (q === "off") return false;
  if (q === "on") return true;
  if (!HOLIDAY_THEME_ENABLED) return false;
  const m = now.getMonth();
  return m === 11 || (m === 0 && now.getDate() === 1);
}

// Whole days from today until the given month/day (counting calendar days).
export function daysUntil(month: number, day: number, now = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), month, day);
  if (target < today) target = new Date(now.getFullYear() + 1, month, day);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}
