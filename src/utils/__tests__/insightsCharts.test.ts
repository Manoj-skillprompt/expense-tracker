import { donutSegments, percents, weekBars, weekRange, yearRange } from '@/utils/insights';

const FRI = new Date(2026, 11, 4, 14, 0); // Friday 4 Dec 2026

describe('insights charts', () => {
  it('week starts on Monday', () => {
    const { start, end } = weekRange(FRI);
    expect(start).toEqual(new Date(2026, 10, 30));
    expect(end).toEqual(new Date(2026, 11, 7));
  });

  it('week bars: max, today, future', () => {
    const rows = [
      { dateIso: new Date(2026, 11, 3, 10).toISOString(), amountPaisa: 522000 },
      { dateIso: new Date(2026, 10, 30, 10).toISOString(), amountPaisa: 100000 },
      { dateIso: new Date(2026, 11, 4, 9).toISOString(), amountPaisa: 50000 },
    ];
    const { bars, totalPaisa } = weekBars(rows, FRI);
    expect(totalPaisa).toBe(672000);
    expect(bars.map((b) => b.label).join('')).toBe('MTWTFSS');
    expect(bars[3]).toMatchObject({ isMax: true, ratio: 1, state: 'past', dayName: 'Thursday' });
    expect(bars[4].state).toBe('today');
    expect(bars[5].state).toBe('future');
  });

  it('donut matches the design maths', () => {
    const segs = donutSegments([
      { key: 'food', value: 32 },
      { key: 'shopping', value: 22 },
    ]);
    const c = 2 * Math.PI * 70;
    expect(segs[0].offset).toBe(-3);
    expect(segs[0].dash).toBeCloseTo((32 / 54) * c - 6);
    expect(segs[1].offset).toBeCloseTo(-(3 + (32 / 54) * c));
    expect(donutSegments([])).toEqual([]);
  });

  it('percents add to 100', () => {
    expect(percents([1, 1, 1])).toEqual([34, 33, 33]);
    expect(percents([0, 0])).toEqual([0, 0]);
  });

  it('B.S. year range starts on Baisakh 1', () => {
    const { start } = yearRange(FRI, 'BS');
    expect(start.getMonth()).toBe(3); // mid-April
    expect(yearRange(FRI, 'AD').start).toEqual(new Date(2026, 0, 1));
  });
});
