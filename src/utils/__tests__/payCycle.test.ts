// Tests run with TZ=Asia/Kathmandu (see package.json "test" script).
import { adMonthRange, bsMonthRange, fromBS, toBS } from '@/utils/bsDate';
import { clampCycleDay, cycleRange, formatCycle, formatCycleRange, ordinal } from '@/utils/payCycle';

const ad = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

describe('clampCycleDay', () => {
  it('coerces settings values into 1–28', () => {
    expect(clampCycleDay('15')).toBe(15);
    expect(clampCycleDay(15.7)).toBe(15);
    expect(clampCycleDay('0')).toBe(1);
    expect(clampCycleDay(31)).toBe(28);
    expect(clampCycleDay('abc')).toBe(1);
    expect(clampCycleDay(null)).toBe(1);
  });
});

describe('cycleRange — A.D.', () => {
  it('start day 1 equals the calendar month', () => {
    const d = ad(2026, 11, 27);
    const r = cycleRange(d, 'AD', 1);
    expect({ startIso: r.startIso, endIso: r.endIso }).toEqual(adMonthRange(d));
  });

  it('after the start day → cycle began this month', () => {
    const r = cycleRange(ad(2026, 12, 3), 'AD', 1);
    expect(r.start).toEqual(ad(2026, 12, 1, 0));
    const r2 = cycleRange(ad(2026, 11, 27), 'AD', 25);
    expect(r2.start).toEqual(ad(2026, 11, 25, 0));
    expect(r2.end).toEqual(ad(2026, 12, 25, 0));
  });

  it('before the start day → cycle began last month', () => {
    const r = cycleRange(ad(2026, 12, 3), 'AD', 25);
    expect(r.start).toEqual(ad(2026, 11, 25, 0));
    expect(r.end).toEqual(ad(2026, 12, 25, 0));
  });

  it('is inclusive at the start instant and exclusive at the end', () => {
    expect(cycleRange(ad(2026, 11, 25, 0), 'AD', 25).start).toEqual(ad(2026, 11, 25, 0));
    const lastMoment = new Date(2026, 10, 24, 23, 59, 59, 999);
    expect(cycleRange(lastMoment, 'AD', 25).start).toEqual(ad(2026, 10, 25, 0));
  });

  it('wraps across the year boundary', () => {
    const r = cycleRange(ad(2027, 1, 10), 'AD', 15);
    expect(r.start).toEqual(ad(2026, 12, 15, 0));
    expect(r.end).toEqual(ad(2027, 1, 15, 0));
  });

  it('handles day 28 through February (non-leap)', () => {
    const r = cycleRange(ad(2027, 3, 1), 'AD', 28);
    expect(r.start).toEqual(ad(2027, 2, 28, 0));
    expect(r.end).toEqual(ad(2027, 3, 28, 0));
  });
});

describe('cycleRange — B.S.', () => {
  it('start day 1 equals the B.S. month', () => {
    const d = ad(2026, 11, 27); // Mangsir 12, 2083
    const r = cycleRange(d, 'BS', 1);
    expect({ startIso: r.startIso, endIso: r.endIso }).toEqual(bsMonthRange(d));
  });

  it('before the start day → previous B.S. month', () => {
    const r = cycleRange(ad(2026, 11, 27), 'BS', 15); // Mangsir 12
    expect(toBS(r.start)).toEqual({ year: 2083, month: 7, day: 15 }); // Kartik 15
    expect(toBS(r.end)).toEqual({ year: 2083, month: 8, day: 15 }); // Mangsir 15
  });

  it('on/after the start day → current B.S. month', () => {
    const r = cycleRange(ad(2026, 11, 27), 'BS', 10);
    expect(toBS(r.start)).toEqual({ year: 2083, month: 8, day: 10 });
    expect(toBS(r.end)).toEqual({ year: 2083, month: 9, day: 10 });
  });

  it('early Baisakh wraps back to Chaitra of the previous year', () => {
    const d = fromBS({ year: 2081, month: 1, day: 5 });
    const r = cycleRange(d, 'BS', 15);
    expect(toBS(r.start)).toEqual({ year: 2080, month: 12, day: 15 });
    expect(toBS(r.end)).toEqual({ year: 2081, month: 1, day: 15 });
  });

  it('late Chaitra rolls forward into Baisakh of the next year', () => {
    const d = fromBS({ year: 2080, month: 12, day: 20 });
    const r = cycleRange(d, 'BS', 15);
    expect(toBS(r.start)).toEqual({ year: 2080, month: 12, day: 15 });
    expect(toBS(r.end)).toEqual({ year: 2081, month: 1, day: 15 });
  });
});

describe('cycleRange — invariants', () => {
  it.each([
    ['AD', 1],
    ['AD', 17],
    ['AD', 28],
    ['BS', 1],
    ['BS', 15],
    ['BS', 28],
  ] as const)('%s day %i: every day of a year sits in exactly one contiguous cycle', (mode, startDay) => {
    for (let i = 0; i < 400; i++) {
      const d = new Date(2025, 0, 1 + i, 13);
      const r = cycleRange(d, mode, startDay);
      expect(r.start.getTime()).toBeLessThanOrEqual(d.getTime());
      expect(r.end.getTime()).toBeGreaterThan(d.getTime());
      // The next cycle starts exactly where this one ends (no gaps / overlaps).
      expect(cycleRange(r.end, mode, startDay).start.getTime()).toBe(r.end.getTime());
    }
  });
});

describe('formatCycle', () => {
  it('shows the month name for day-1 cycles and a span otherwise', () => {
    const d = ad(2026, 11, 27);
    expect(formatCycle(cycleRange(d, 'BS', 1), 'BS', 1)).toBe('Mangsir 2083');
    expect(formatCycle(cycleRange(d, 'BS', 15), 'BS', 15)).toBe('Kartik 15 – Mangsir 14');
    expect(formatCycle(cycleRange(d, 'AD', 25), 'AD', 25)).toBe('Nov 25 – Dec 24');
  });

  it('formats the cycle with its days', () => {
    const d = ad(2026, 11, 27);
    expect(formatCycleRange(cycleRange(d, 'AD', 1), 'AD')).toBe('Nov 1 – 30, 2026');
    expect(formatCycleRange(cycleRange(d, 'AD', 25), 'AD')).toBe('Nov 25 – Dec 24, 2026');
    expect(formatCycleRange(cycleRange(ad(2026, 12, 30), 'AD', 25), 'AD')).toBe('Dec 25, 2026 – Jan 24, 2027');
    expect(formatCycleRange(cycleRange(d, 'BS', 1), 'BS')).toMatch(/^Mangsir 1 – (29|30), 2083$/);
    expect(formatCycleRange(cycleRange(d, 'BS', 15), 'BS')).toBe('Kartik 15 – Mangsir 14, 2083');
  });

  it('builds ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 28].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '28th',
    ]);
  });
});
