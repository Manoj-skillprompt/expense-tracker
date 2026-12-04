import { SPENDING_NATURES, type SpendingNature } from '@/db/types';

import { bsNextMonthStart, fromBS, localYmd, toBS, type CalendarMode } from './bsDate';

/** Whole-number percentages that always add up to 100 (largest-remainder rounding). */
export function naturePercents(totals: Record<SpendingNature, number>): Record<SpendingNature, number> {
  const sum = SPENDING_NATURES.reduce((s, n) => s + totals[n], 0);
  const out: Record<SpendingNature, number> = { must: 0, need: 0, want: 0 };
  if (sum <= 0) return out;
  const raw = SPENDING_NATURES.map((n) => ({ n, exact: (totals[n] / sum) * 100 }));
  for (const r of raw) out[r.n] = Math.floor(r.exact);
  let left = 100 - SPENDING_NATURES.reduce((s, n) => s + out[n], 0);
  for (const r of [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
    if (left <= 0) break;
    out[r.n] += 1;
    left -= 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Period ranges + chart maths for the Insights screen
// ---------------------------------------------------------------------------


export type InsightPeriod = 'week' | 'month' | 'year';

/** Monday-start week containing `now`: [start, end) at local midnight. */
export function weekRange(now: Date): { start: Date; end: Date } {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start, end };
}

/** The B.S. or A.D. year containing `now`. */
export function yearRange(now: Date, mode: CalendarMode): { start: Date; end: Date } {
  if (mode === 'AD') return { start: new Date(now.getFullYear(), 0, 1), end: new Date(now.getFullYear() + 1, 0, 1) };
  const y = toBS(now).year;
  return { start: fromBS({ year: y, month: 1, day: 1 }), end: bsNextMonthStart(y, 12) };
}

export interface WeekBar {
  label: string;
  /** 0..1 of the week's max day. */
  ratio: number;
  totalPaisa: number;
  state: 'past' | 'today' | 'future';
  isMax: boolean;
  dayName: string;
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** 7 bars, Monday first, from raw expense rows of the week. */
export function weekBars(rows: { dateIso: string; amountPaisa: number }[], now: Date): { bars: WeekBar[]; totalPaisa: number } {
  const { start } = weekRange(now);
  const totals = new Array<number>(7).fill(0);
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    keys.push(localYmd(d));
  }
  for (const r of rows) {
    const i = keys.indexOf(localYmd(new Date(r.dateIso)));
    if (i >= 0) totals[i] += r.amountPaisa;
  }
  const max = Math.max(...totals);
  const todayKey = localYmd(now);
  const todayIdx = keys.indexOf(todayKey);
  const maxIdx = max > 0 ? totals.indexOf(max) : -1;
  return {
    totalPaisa: totals.reduce((a, b) => a + b, 0),
    bars: totals.map((v, i) => ({
      label: DAY_LETTERS[i],
      dayName: DAY_NAMES[i],
      totalPaisa: v,
      ratio: max > 0 ? v / max : 0,
      state: i < todayIdx ? 'past' : i === todayIdx ? 'today' : 'future',
      isMax: i === maxIdx,
    })),
  };
}

export interface DonutSegment {
  key: string;
  dash: number;
  gap: number;
  offset: number;
}

/**
 * Donut arcs for `circle` strokes (r 70, round caps, small gaps), matching the
 * design's maths: each arc is its share of the circumference minus 6, starting
 * 3 units after the previous one.
 */
export function donutSegments(values: { key: string; value: number }[], r = 70): DonutSegment[] {
  const c = 2 * Math.PI * r;
  const total = values.reduce((s, v) => s + v.value, 0);
  if (total <= 0) return [];
  let start = 3;
  const out: DonutSegment[] = [];
  for (const v of values) {
    const len = (v.value / total) * c;
    const dash = Math.max(0.1, len - 6);
    out.push({ key: v.key, dash, gap: c - dash, offset: -start });
    start += len;
  }
  return out;
}

/** Whole percentages adding up to 100 for any list (largest remainder). */
export function percents(values: number[]): number[] {
  const sum = values.reduce((a, b) => a + b, 0);
  if (sum <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / sum) * 100);
  const out = exact.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  for (const i of exact.map((e, i) => ({ i, f: e % 1 })).sort((a, b) => b.f - a.f).map((x) => x.i)) {
    if (left <= 0) break;
    out[i] += 1;
    left -= 1;
  }
  return out;
}
