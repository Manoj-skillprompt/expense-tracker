import { dayStreak } from '@/utils/streak';

const NOW = new Date(2026, 11, 4, 9, 0);
const at = (d: number, h = 12) => new Date(2026, 11, d, h).toISOString();

describe('dayStreak', () => {
  it('counts back from today', () => {
    expect(dayStreak([at(4), at(3), at(3, 8), at(2)], NOW)).toBe(3);
  });
  it('keeps yesterday’s streak before today’s first entry', () => {
    expect(dayStreak([at(3), at(2)], NOW)).toBe(2);
  });
  it('breaks on a gap', () => {
    expect(dayStreak([at(4), at(2)], NOW)).toBe(1);
    expect(dayStreak([at(1)], NOW)).toBe(0);
    expect(dayStreak([], NOW)).toBe(0);
  });
});
