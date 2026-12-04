/** When to nudge the user to back up. Pure, so it is unit-tested. */

export const REMIND_AFTER_DAYS = 7;
export const SNOOZE_DAYS = 3;
/** Automatic Drive backup runs at most this often. */
export const AUTO_BACKUP_EVERY_HOURS = 20;

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

const time = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
};

export interface ReminderInput {
  now: Date;
  transactionCount: number;
  lastBackupAt: string | null;
  snoozeUntil: string | null;
}

export type Reminder = { show: false } | { show: true; daysSince: number | null };

export function backupReminder({ now, transactionCount, lastBackupAt, snoozeUntil }: ReminderInput): Reminder {
  if (transactionCount === 0) return { show: false }; // nothing to lose yet
  const snooze = time(snoozeUntil);
  if (snooze !== null && now.getTime() < snooze) return { show: false };
  const last = time(lastBackupAt);
  if (last === null) return { show: true, daysSince: null };
  const days = Math.floor((now.getTime() - last) / DAY_MS);
  return days >= REMIND_AFTER_DAYS ? { show: true, daysSince: days } : { show: false };
}

export function snoozeUntil(now: Date): string {
  return new Date(now.getTime() + SNOOZE_DAYS * DAY_MS).toISOString();
}

/** True when an automatic Drive backup is due. */
export function autoBackupDue(now: Date, lastDriveBackupAt: string | null): boolean {
  const last = time(lastDriveBackupAt);
  return last === null || now.getTime() - last >= AUTO_BACKUP_EVERY_HOURS * HOUR_MS;
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "9 days ago", "never". */
export function formatAgo(iso: string | null, now: Date = new Date()): string {
  const t = time(iso);
  if (t === null) return 'never';
  const diff = Math.max(0, now.getTime() - t);
  if (diff < 60_000) return 'just now';
  if (diff < HOUR_MS) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < DAY_MS) return `${Math.floor(diff / HOUR_MS)} h ago`;
  const days = Math.floor(diff / DAY_MS);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}
