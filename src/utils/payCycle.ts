/**
 * Budget / salary cycle math. A cycle starts on `startDay` (1–28) of a month in
 * the active calendar and runs until the same day of the next month.
 * startDay = 1 is exactly the calendar month.
 *
 * 28 is the cap because every A.D. month has ≥ 28 days and every B.S. month ≥ 29,
 * so the start day always exists.
 */
import { bsNextMonthStart, formatChipDate, formatMonth, fromBS, toBS, type CalendarMode } from './bsDate';

export const MIN_CYCLE_DAY = 1;
export const MAX_CYCLE_DAY = 28;

export interface CycleRange {
  /** Local-midnight start, inclusive. */
  start: Date;
  /** Local-midnight start of the NEXT cycle, exclusive. */
  end: Date;
  startIso: string;
  endIso: string;
}

/** Coerce anything (DB string, user input) to a valid start day; falls back to 1. */
export function clampCycleDay(value: unknown): number {
  const n = typeof value === 'string' ? Number.parseInt(value, 10) : typeof value === 'number' ? Math.trunc(value) : NaN;
  if (!Number.isFinite(n)) return MIN_CYCLE_DAY;
  return Math.min(MAX_CYCLE_DAY, Math.max(MIN_CYCLE_DAY, n));
}

function range(start: Date, end: Date): CycleRange {
  return { start, end, startIso: start.toISOString(), endIso: end.toISOString() };
}

function adCycle(date: Date, startDay: number): CycleRange {
  const y = date.getFullYear();
  const m = date.getMonth();
  // Before the start day → still inside the cycle that began last month.
  const startMonth = date.getDate() >= startDay ? m : m - 1;
  // Date() normalises month -1 / 12 into the neighbouring year.
  return range(new Date(y, startMonth, startDay), new Date(y, startMonth + 1, startDay));
}

function bsCycle(date: Date, startDay: number): CycleRange {
  const bs = toBS(date);
  let { year, month } = bs;
  if (bs.day < startDay) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
  }
  // From this year's table (not fromBS of the next year), so Chaitra 2090 works too.
  const end = bsNextMonthStart(year, month);
  end.setDate(end.getDate() + startDay - 1);
  return range(fromBS({ year, month, day: startDay }), end);
}

/** The cycle containing `date`, as a half-open range for `date_iso >= ? AND date_iso < ?`. */
export function cycleRange(date: Date, mode: CalendarMode, startDay: number): CycleRange {
  const day = clampCycleDay(startDay);
  return mode === 'BS' ? bsCycle(date, day) : adCycle(date, day);
}

/** "Mangsir 2083" for calendar-month cycles, otherwise "Mangsir 15 – Poush 14". */
export function formatCycle(r: CycleRange, mode: CalendarMode, startDay: number): string {
  if (clampCycleDay(startDay) === 1) return formatMonth(r.start, mode);
  const lastDay = new Date(r.end.getTime() - 1);
  return `${formatChipDate(r.start, mode)} – ${formatChipDate(lastDay, mode)}`;
}

/** "1st", "2nd", "23rd" … for the settings picker. */
export function ordinal(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

/** The cycle with its days: "Mangsir 1 – 30, 2083" or "Mangsir 15 – Poush 14, 2083". */
export function formatCycleRange(r: CycleRange, mode: CalendarMode): string {
  const lastDay = new Date(r.end.getTime() - 1);
  const ymd = (d: Date) => (mode === 'BS' ? toBS(d) : { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() });
  const a = ymd(r.start);
  const b = ymd(lastDay);
  const from = a.year === b.year ? formatChipDate(r.start, mode) : `${formatChipDate(r.start, mode)}, ${a.year}`;
  const to = a.year === b.year && a.month === b.month ? String(b.day) : formatChipDate(lastDay, mode);
  return `${from} – ${to}, ${b.year}`;
}
