import { autoBackupDue, backupReminder, formatAgo, snoozeUntil } from '@/utils/backupReminder';

const NOW = new Date('2026-12-04T12:00:00.000Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString();
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

describe('backupReminder', () => {
  const base = { now: NOW, transactionCount: 10, lastBackupAt: null, snoozeUntil: null };

  it('stays quiet when there is nothing to back up', () => {
    expect(backupReminder({ ...base, transactionCount: 0 })).toEqual({ show: false });
  });

  it('nudges when the user never backed up', () => {
    expect(backupReminder(base)).toEqual({ show: true, daysSince: null });
  });

  it('nudges only after 7 days', () => {
    expect(backupReminder({ ...base, lastBackupAt: daysAgo(6.9) })).toEqual({ show: false });
    expect(backupReminder({ ...base, lastBackupAt: daysAgo(7) })).toEqual({ show: true, daysSince: 7 });
    expect(backupReminder({ ...base, lastBackupAt: daysAgo(30) })).toEqual({ show: true, daysSince: 30 });
  });

  it('respects snooze, then nudges again', () => {
    const snoozed = { ...base, lastBackupAt: daysAgo(10), snoozeUntil: snoozeUntil(new Date(NOW.getTime() - 86_400_000)) };
    expect(backupReminder(snoozed)).toEqual({ show: false });
    expect(backupReminder({ ...snoozed, now: new Date(NOW.getTime() + 3 * 86_400_000) }).show).toBe(true);
  });

  it('treats garbage dates as missing', () => {
    expect(backupReminder({ ...base, lastBackupAt: 'nope', snoozeUntil: 'nope' })).toEqual({ show: true, daysSince: null });
  });
});

describe('autoBackupDue', () => {
  it('runs when never done or 20+ hours ago', () => {
    expect(autoBackupDue(NOW, null)).toBe(true);
    expect(autoBackupDue(NOW, hoursAgo(19.9))).toBe(false);
    expect(autoBackupDue(NOW, hoursAgo(20))).toBe(true);
  });
});

describe('formatAgo', () => {
  it('formats human-friendly ages', () => {
    expect(formatAgo(null, NOW)).toBe('never');
    expect(formatAgo(new Date(NOW.getTime() - 10_000).toISOString(), NOW)).toBe('just now');
    expect(formatAgo(hoursAgo(0.5), NOW)).toBe('30 min ago');
    expect(formatAgo(hoursAgo(5), NOW)).toBe('5 h ago');
    expect(formatAgo(daysAgo(1.2), NOW)).toBe('yesterday');
    expect(formatAgo(daysAgo(9), NOW)).toBe('9 days ago');
  });
});
