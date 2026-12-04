/**
 * Bikram Sambat adapter. This is the ONLY module that imports the converter
 * library, so it can be swapped without touching the rest of the app.
 *
 * Conventions:
 * - Storage is always ISO-8601 UTC (`Date#toISOString()`).
 * - "Calendar day" means the device-local day (Nepal users are UTC+5:45).
 */
import NepaliDate from 'nepali-date-converter';

import { AD_MONTHS, BS_MONTHS } from '@/constants/labels';

export type CalendarMode = 'BS' | 'AD';

export interface BSDate {
  year: number;
  /** 1–12 (1 = Baisakh) */
  month: number;
  day: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar date of `d` as YYYY-MM-DD. */
export function localYmd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseYmd(s: string): { y: number; m: number; d: number } {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

/** Local midnight for a YYYY-MM-DD string. */
function localMidnight(ymd: string): Date {
  const { y, m, d } = parseYmd(ymd);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

const DAY_MS = 86_400_000;

/** Whole days since 1970-01-01 for a YYYY-MM-DD string (UTC math, so no DST drift). */
function epochDay(ymd: string): number {
  const { y, m, d } = parseYmd(ymd);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

/**
 * Corrections for years where the bundled library disagrees with the official calendar
 * published each year by the Nepal Panchang Nirnayak Samiti. Empty while the library is
 * correct. If a year is ever wrong, add its Baisakh 1 (A.D.) and 12 month lengths here and
 * ship it with `eas update` — no store release needed. See README "B.S. calendar data".
 *
 * Example: 2083: { baisakh1: '2026-04-14', days: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30] }
 */
export const OFFICIAL_YEARS: Record<number, { baisakh1: string; days: number[] }> = {};

function startsFromLengths(baisakh1: string, days: number[]): number[] {
  const starts = [epochDay(baisakh1)];
  for (const n of days) starts.push(starts[starts.length - 1] + n);
  return starts;
}

/** Epoch day of the 1st of a B.S. month, from the library (month 1–12). Throws outside 2000–2090. */
function libraryMonthStart(year: number, month: number): number {
  return epochDay(localYmd(new NepaliDate(year, month - 1, 1).toJsDate()));
}

/** Epoch day of Baisakh 1 … Chaitra 1 of a B.S. year, plus Baisakh 1 of the next year (13 entries). */
const monthStartCache = new Map<number, number[]>();
function bsMonthStarts(year: number): number[] {
  let starts = monthStartCache.get(year);
  if (starts) return starts;
  const official = OFFICIAL_YEARS[year];
  if (official) {
    starts = startsFromLengths(official.baisakh1, official.days);
  } else {
    starts = [];
    for (let m = 1; m <= 12; m++) starts.push(libraryMonthStart(year, m));
    const next = OFFICIAL_YEARS[year + 1];
    let nextNewYear: number;
    if (next) nextNewYear = epochDay(next.baisakh1);
    else {
      try {
        nextNewYear = libraryMonthStart(year + 1, 1);
      } catch {
        // Past the library's last year (B.S. 2090): approximate Chaitra as 30 days.
        nextNewYear = starts[11] + 30;
      }
    }
    starts.push(nextNewYear);
  }
  monthStartCache.set(year, starts);
  return starts;
}

/**
 * A.D. → B.S. for the device-local day.
 *
 * Uses a per-year table of month starts (library data plus OFFICIAL_YEARS
 * corrections), so both directions always agree. Cached per B.S. year.
 */
export function toBS(date: Date | string): BSDate {
  const d = typeof date === 'string' ? new Date(date) : date;
  const day = epochDay(localYmd(d));
  // The B.S. year is A.D. + 57 from Baisakh 1 (mid-April) onward, A.D. + 56 before it.
  let year = d.getFullYear() + 57;
  let starts: number[];
  try {
    starts = bsMonthStarts(year);
  } catch {
    // Jan–Apr of the library's last year (B.S. 2090): A.D. + 57 is past the table, the answer is A.D. + 56.
    year -= 1;
    starts = bsMonthStarts(year);
  }
  if (day < starts[0]) {
    year -= 1;
    starts = bsMonthStarts(year);
  }
  if (day >= starts[12]) throw new RangeError(`${localYmd(d)} is outside the supported B.S. range`);
  let m = 11;
  while (m > 0 && day < starts[m]) m--;
  return { year, month: m + 1, day: day - starts[m] + 1 };
}

const epochToLocal = (epoch: number) => localMidnight(new Date(epoch * DAY_MS).toISOString().slice(0, 10));

/** Local-midnight Date for a B.S. date. */
export function fromBS(bs: BSDate): Date {
  // Via the (corrected) month-start table so both directions agree.
  return epochToLocal(bsMonthStarts(bs.year)[bs.month - 1] + bs.day - 1);
}

/**
 * Local midnight of the 1st of the month AFTER B.S. `year`/`month` (month 12 → next Baisakh 1).
 * Read from this year's table, so it also works in the library's last year (2090).
 */
export function bsNextMonthStart(year: number, month: number): Date {
  return epochToLocal(bsMonthStarts(year)[month]);
}

/** "Mangsir 12, 2083" */
export function formatBS(date: Date | string): string {
  const bs = toBS(date);
  return `${BS_MONTHS[bs.month - 1]} ${bs.day}, ${bs.year}`;
}

/** "Mangsir 2083" */
export function formatBSMonth(date: Date | string): string {
  const bs = toBS(date);
  return `${BS_MONTHS[bs.month - 1]} ${bs.year}`;
}

/** "Nov 27, 2026" (local) */
export function formatAD(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return `${AD_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatADMonth(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return `${AD_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDate(date: Date | string, mode: CalendarMode): string {
  return mode === 'BS' ? formatBS(date) : formatAD(date);
}

export function formatMonth(date: Date | string, mode: CalendarMode): string {
  return mode === 'BS' ? formatBSMonth(date) : formatADMonth(date);
}

/** Short chip label: "B.S. Mangsir 12" / "A.D. Nov 27". */
export function formatChipDate(date: Date | string, mode: CalendarMode): string {
  if (mode === 'BS') {
    const bs = toBS(date);
    return `${BS_MONTHS[bs.month - 1]} ${bs.day}`;
  }
  const d = typeof date === 'string' ? new Date(date) : date;
  return `${AD_MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** Stable key for grouping by local calendar day (same in both modes). */
export function dayKey(date: Date | string): string {
  return localYmd(typeof date === 'string' ? new Date(date) : date);
}

/**
 * The B.S. month containing `date`, as a half-open ISO range [startIso, endIso)
 * suitable for `WHERE date_iso >= ? AND date_iso < ?`.
 */
export function bsMonthRange(date: Date = new Date()): { startIso: string; endIso: string } {
  const bs = toBS(date);
  const start = fromBS({ year: bs.year, month: bs.month, day: 1 });
  const end = bsNextMonthStart(bs.year, bs.month);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

/** Same as bsMonthRange but for the Gregorian month. */
export function adMonthRange(date: Date = new Date()): { startIso: string; endIso: string } {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export function monthRange(date: Date, mode: CalendarMode) {
  return mode === 'BS' ? bsMonthRange(date) : adMonthRange(date);
}
