import { localYmd } from './bsDate';

/**
 * Consecutive days with at least one entry, ending today — or yesterday, so the
 * streak doesn't drop to 0 in the morning before today's first entry.
 */
export function dayStreak(dateIsos: string[], now: Date = new Date()): number {
  const days = new Set(dateIsos.map((d) => localYmd(new Date(d))));
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(localYmd(cursor))) cursor.setDate(cursor.getDate() - 1);
  let n = 0;
  while (days.has(localYmd(cursor))) {
    n += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return n;
}
