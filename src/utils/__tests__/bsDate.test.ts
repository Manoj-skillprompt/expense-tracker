// Tests run with TZ=Asia/Kathmandu (see package.json "test" script).
import {
  bsMonthRange,
  dayKey,
  formatAD,
  formatBS,
  formatChipDate,
  formatDate,
  fromBS,
  localYmd,
  toBS,
} from '@/utils/bsDate';

describe('bsDate', () => {
  it('converts a known AD date to B.S.', () => {
    expect(toBS(new Date(2026, 10, 27))).toEqual({ year: 2083, month: 8, day: 11 });
    expect(formatBS(new Date(2026, 10, 27))).toBe('Mangsir 11, 2083');
  });

  it('handles new year boundary (Baisakh 1, 2081 = 2024-04-13)', () => {
    expect(toBS(new Date(2024, 3, 13))).toEqual({ year: 2081, month: 1, day: 1 });
    expect(toBS(new Date(2024, 3, 12)).month).toBe(12);
  });

  it('uses the LOCAL day for ISO strings (late-night entry in Nepal)', () => {
    // 2026-11-26T20:00Z == 2026-11-27 01:45 in Kathmandu
    expect(formatBS('2026-11-26T20:00:00.000Z')).toBe('Mangsir 11, 2083');
    expect(dayKey('2026-11-26T20:00:00.000Z')).toBe('2026-11-27');
  });

  it('round-trips fromBS(toBS(d))', () => {
    const d = new Date(2026, 10, 27);
    expect(fromBS(toBS(d)).getTime()).toBe(d.getTime());
  });

  it('computes a half-open B.S. month range', () => {
    const { startIso, endIso } = bsMonthRange(new Date(2026, 10, 27));
    const start = new Date(startIso);
    const end = new Date(endIso);
    expect(toBS(start)).toEqual({ year: 2083, month: 8, day: 1 });
    expect(toBS(end)).toEqual({ year: 2083, month: 9, day: 1 });
    const lastDay = new Date(end.getTime() - 1);
    expect(toBS(lastDay).month).toBe(8);
  });

  it('wraps Chaitra → Baisakh of next year', () => {
    const { endIso } = bsMonthRange(new Date(2024, 3, 1)); // Chaitra 2080
    expect(toBS(new Date(endIso))).toEqual({ year: 2081, month: 1, day: 1 });
  });

  it('formats AD and switches by mode', () => {
    const d = new Date(2026, 10, 27);
    expect(formatAD(d)).toBe('Nov 27, 2026');
    expect(formatDate(d, 'AD')).toBe('Nov 27, 2026');
    expect(formatDate(d, 'BS')).toBe('Mangsir 11, 2083');
    expect(formatChipDate(d, 'BS')).toBe('Mangsir 11');
  });
});

describe('toBS matches the official calendar', () => {
  it('handles the last days of Chaitra 2081 and Mangsir 2082', () => {
    expect(toBS(new Date(2025, 3, 13))).toEqual({ year: 2081, month: 12, day: 31 });
    expect(toBS(new Date(2025, 3, 14))).toEqual({ year: 2082, month: 1, day: 1 });
    expect(toBS(new Date(2025, 11, 15))).toEqual({ year: 2082, month: 8, day: 29 });
    expect(toBS(new Date(2025, 11, 16))).toEqual({ year: 2082, month: 9, day: 1 });
  });

  it('matches every month start of the official 2082 and 2083 calendars', () => {
    // Guard for library upgrades: Baisakh 1 … Chaitra 1, from the published calendars.
    const official: Record<number, string[]> = {
      2082: ['2025-04-14', '2025-05-15', '2025-06-15', '2025-07-17', '2025-08-17', '2025-09-17', '2025-10-18', '2025-11-17', '2025-12-16', '2026-01-15', '2026-02-13', '2026-03-15'],
      2083: ['2026-04-14', '2026-05-15', '2026-06-15', '2026-07-17', '2026-08-17', '2026-09-17', '2026-10-18', '2026-11-17', '2026-12-16', '2027-01-15', '2027-02-13', '2027-03-15'],
    };
    for (const [year, starts] of Object.entries(official)) {
      starts.forEach((ymd, i) => {
        expect(localYmd(fromBS({ year: Number(year), month: i + 1, day: 1 }))).toBe(ymd);
      });
    }
  });

  it('has 29–32 days in every month from 2000 to 2089', () => {
    for (let y = 2000; y <= 2089; y++) {
      for (let m = 1; m <= 12; m++) {
        const next = m === 12 ? { year: y + 1, month: 1, day: 1 } : { year: y, month: m + 1, day: 1 };
        const days = Math.round((fromBS(next).getTime() - fromBS({ year: y, month: m, day: 1 }).getTime()) / 86_400_000);
        expect(days).toBeGreaterThanOrEqual(29);
        expect(days).toBeLessThanOrEqual(32);
      }
    }
  });

  it('handles Mangsir 2083 (old library was a day off Kartik–Magh)', () => {
    expect(toBS(new Date(2026, 9, 17))).toEqual({ year: 2083, month: 6, day: 31 });
    expect(toBS(new Date(2026, 9, 18))).toEqual({ year: 2083, month: 7, day: 1 });
    expect(toBS(new Date(2026, 10, 17))).toEqual({ year: 2083, month: 8, day: 1 });
    expect(toBS(new Date(2026, 11, 4))).toEqual({ year: 2083, month: 8, day: 18 });
    expect(toBS(new Date(2026, 11, 15))).toEqual({ year: 2083, month: 8, day: 29 });
    expect(toBS(new Date(2026, 11, 16))).toEqual({ year: 2083, month: 9, day: 1 });
    expect(toBS(new Date(2027, 0, 15))).toEqual({ year: 2083, month: 10, day: 1 });
    expect(toBS(new Date(2027, 1, 13))).toEqual({ year: 2083, month: 11, day: 1 });
    expect(toBS(new Date(2027, 3, 14))).toEqual({ year: 2084, month: 1, day: 1 });
    expect(fromBS({ year: 2083, month: 8, day: 1 })).toEqual(new Date(2026, 10, 17));
  });

  it('round-trips every day from 2020 to 2030 and never skips or repeats a day', () => {
    let prev = toBS(new Date(2019, 11, 31));
    for (let i = 0; i < 4018; i++) {
      const d = new Date(2020, 0, 1 + i);
      const bs = toBS(d);
      expect(fromBS(bs).getTime()).toBe(d.getTime());
      const consecutive =
        (bs.year === prev.year && bs.month === prev.month && bs.day === prev.day + 1) ||
        (bs.day === 1 && (bs.month === prev.month + 1 || (bs.month === 1 && prev.month === 12 && bs.year === prev.year + 1)));
      expect(consecutive).toBe(true);
      prev = bs;
    }
  });
});

describe('the library\'s last year (B.S. 2090)', () => {
  it('converts Jan–Apr 2034, which A.D. + 57 would look up in 2091', () => {
    expect(toBS(new Date(2033, 11, 30))).toEqual({ year: 2090, month: 9, day: 15 });
    expect(toBS(new Date(2034, 0, 5)).year).toBe(2090);
    expect(toBS(new Date(2034, 0, 5)).month).toBe(9);
  });

  it('gives month ranges through Chaitra 2090 without asking for 2091', () => {
    const chaitra = fromBS({ year: 2090, month: 12, day: 5 });
    const r = bsMonthRange(chaitra);
    expect(new Date(r.startIso)).toEqual(fromBS({ year: 2090, month: 12, day: 1 }));
    expect(new Date(r.endIso).getTime()).toBeGreaterThan(chaitra.getTime());
  });

  it('throws a clear error past the end of the table', () => {
    expect(() => toBS(new Date(2035, 0, 1))).toThrow();
  });
});
