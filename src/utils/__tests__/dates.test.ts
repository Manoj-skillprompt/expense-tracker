import { dateTimeLabel, dayLabel, formatTime, greetingKey, rowMeta } from '@/utils/dates';

const NOW = new Date(2026, 11, 4, 14, 0); // Fri 4 Dec 2026

describe('dates', () => {
  it('formatTime', () => {
    expect(formatTime(new Date(2026, 0, 1, 9, 20))).toBe('9:20 AM');
    expect(formatTime(new Date(2026, 0, 1, 0, 5))).toBe('12:05 AM');
    expect(formatTime(new Date(2026, 0, 1, 12, 0))).toBe('12:00 PM');
    expect(formatTime(new Date(2026, 0, 1, 21, 0))).toBe('9:00 PM');
  });

  it('dayLabel', () => {
    expect(dayLabel(new Date(2026, 11, 4, 1), 'AD', NOW)).toBe('Today');
    expect(dayLabel(new Date(2026, 11, 3, 23), 'AD', NOW)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 11, 2, 10), 'AD', NOW)).toBe('Wed, Dec 2');
    expect(dayLabel(new Date(2026, 11, 2, 10), 'BS', NOW)).toBe('Wed, Mangsir 16');
  });

  it('rowMeta and dateTimeLabel', () => {
    expect(rowMeta(new Date(2026, 11, 4, 9, 20), 'AD', NOW)).toBe('9:20 AM');
    expect(rowMeta(new Date(2026, 11, 1, 9, 20), 'AD', NOW)).toBe('Dec 1');
    expect(dateTimeLabel(new Date(2026, 11, 4, 9, 20), 'AD', NOW)).toBe('Today, 9:20 AM');
  });

  it('greeting', () => {
    expect(greetingKey(new Date(2026, 0, 1, 8))).toBe('greet_morning');
    expect(greetingKey(new Date(2026, 0, 1, 13))).toBe('greet_afternoon');
    expect(greetingKey(new Date(2026, 0, 1, 19))).toBe('greet_evening');
  });
});
