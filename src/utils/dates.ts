/** Display helpers for times and day labels (B.S. or A.D. aware). */
import { AD_MONTHS, BS_MONTHS, WEEKDAYS_SHORT } from '@/constants/labels';

import { localYmd, toBS, type CalendarMode } from './bsDate';

/** "9:20 AM" */
export function formatTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Dec 2" / "Mangsir 17" */
export function formatShortDate(date: Date | string, mode: CalendarMode): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (mode === 'BS') {
    const bs = toBS(d);
    return `${BS_MONTHS[bs.month - 1]} ${bs.day}`;
  }
  return `${AD_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

function daysBetween(a: Date, b: Date): number {
  const da = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const db = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((db.getTime() - da.getTime()) / 86_400_000);
}

/** "Today" / "Yesterday" / "Wed, Dec 2" (header case is applied by the UI). */
export function dayLabel(date: Date | string, mode: CalendarMode, now: Date = new Date()): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const diff = daysBetween(d, now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return `${WEEKDAYS_SHORT[d.getDay()]}, ${formatShortDate(d, mode)}`;
}

/** Row caption after the category: the time for today, else the short date. */
export function rowMeta(date: Date | string, mode: CalendarMode, now: Date = new Date()): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return localYmd(d) === localYmd(now) ? formatTime(d) : formatShortDate(d, mode);
}

/** "Today, 9:20 AM" / "Yesterday, 9:00 PM" / "Wed, Dec 2, 1:10 PM" for the Confirm date row. */
export function dateTimeLabel(date: Date | string, mode: CalendarMode, now: Date = new Date()): string {
  return `${dayLabel(date, mode, now)}, ${formatTime(date)}`;
}

/** Good morning / afternoon / evening key. */
export function greetingKey(now: Date = new Date()): 'greet_morning' | 'greet_afternoon' | 'greet_evening' {
  const h = now.getHours();
  if (h < 12) return 'greet_morning';
  if (h < 17) return 'greet_afternoon';
  return 'greet_evening';
}
