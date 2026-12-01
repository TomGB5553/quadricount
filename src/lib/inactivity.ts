const DAY = 24 * 60 * 60 * 1000;

export const INACTIVE_AFTER_DAYS = 14; // no expense/payment for this long → "dead"
export const FIRST_SNOOZE_DAYS = 30; // after the 1st "Not now"
export const NEXT_SNOOZE_DAYS = 90; // after every later "Not now"

/** Latest activity of a group: its newest expense or payment, or its creation date. */
export function lastActivity(groupCreatedAt: string, expenseDates: string[]): Date {
  let t = new Date(groupCreatedAt).getTime();
  for (const d of expenseDates) t = Math.max(t, new Date(d).getTime());
  return new Date(t);
}

/**
 * Is the group dead (no expense for 14 days) and should we suggest archiving?
 * - "Not now" hides it for 30 days, then every 90 days after that.
 * - A new expense or payment after the last "Not now" resets everything.
 */
export function shouldSuggestArchive(opts: {
  lastActivity: Date;
  dismissedAt: string | null;
  dismissals: number;
  now?: Date;
}): boolean {
  const now = (opts.now ?? new Date()).getTime();
  const last = opts.lastActivity.getTime();
  if (now - last < INACTIVE_AFTER_DAYS * DAY) return false;

  const dismissed = opts.dismissedAt ? new Date(opts.dismissedAt).getTime() : null;
  // Never dismissed, or dismissed before the latest activity → fresh cycle
  if (dismissed === null || dismissed < last || opts.dismissals <= 0) return true;

  const snooze = opts.dismissals === 1 ? FIRST_SNOOZE_DAYS : NEXT_SNOOZE_DAYS;
  return now - dismissed >= snooze * DAY;
}

/** True when a dismissal now should start a new count (activity since last one). */
export function dismissalResets(lastActivity: Date, dismissedAt: string | null): boolean {
  return !dismissedAt || new Date(dismissedAt).getTime() < lastActivity.getTime();
}

/** Whole days since the given date. */
export function daysSince(d: Date, now: Date = new Date()): number {
  return Math.floor((now.getTime() - d.getTime()) / DAY);
}
