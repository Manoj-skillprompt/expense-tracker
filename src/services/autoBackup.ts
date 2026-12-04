/**
 * Backup bookkeeping + automatic Google Drive backup.
 *
 * Automatic backup is opportunistic and cheap: at most once every 20 h, tried
 * (1) a few seconds after the app opens, (2) when the app goes to the background,
 * and (3) from an OS background task when the phone allows it. Failures are
 * stored (shown in Settings) and never interrupt the user.
 */
import * as BackgroundTask from 'expo-background-task';
import { randomUUID } from 'expo-crypto';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import * as TaskManager from 'expo-task-manager';

import { DATABASE_NAME, initDatabase } from '@/db/client';
import { settingsRepo } from '@/db/repositories/settingsRepo';
import { backupFileName } from '@/utils/backupFormat';
import { autoBackupDue } from '@/utils/backupReminder';

import { collectBackup } from './backupService';
import { BACKUP_KEYS } from './backupKeys';
import { isDriveAvailable, uploadDriveBackup } from './googleDrive';

export { BACKUP_KEYS };

export type BackupKind = 'file' | 'drive';

// ---- change notifications (so banners / Settings refresh without a data reload) ----
const listeners = new Set<() => void>();
export function onBackupStatusChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function emitBackupStatusChange() {
  for (const fn of listeners) fn();
}

export async function recordBackup(db: SQLiteDatabase, kind: BackupKind, now: Date = new Date()) {
  const iso = now.toISOString();
  await settingsRepo.set(db, BACKUP_KEYS.lastBackupAt, iso);
  await settingsRepo.set(db, BACKUP_KEYS.lastBackupKind, kind);
  if (kind === 'drive') {
    await settingsRepo.set(db, BACKUP_KEYS.lastDriveBackupAt, iso);
    await settingsRepo.set(db, BACKUP_KEYS.lastDriveError, '');
  }
  emitBackupStatusChange();
}

export async function snoozeReminder(db: SQLiteDatabase, until: string) {
  await settingsRepo.set(db, BACKUP_KEYS.snoozeUntil, until);
  emitBackupStatusChange();
}

/** This install's id (created on first use). Device-only: never exported or restored. */
async function getDeviceId(db: SQLiteDatabase): Promise<string> {
  const existing = await settingsRepo.get(db, BACKUP_KEYS.deviceId);
  if (existing) return existing;
  const id = randomUUID();
  await settingsRepo.set(db, BACKUP_KEYS.deviceId, id);
  return id;
}

// ---- Drive backup ----
let inFlight: Promise<void> | null = null;

/** Upload today's backup to Drive. Concurrent calls share one upload. */
export function runDriveBackup(db: SQLiteDatabase): Promise<void> {
  if (!inFlight) {
    inFlight = (async () => {
      try {
        const backup = await collectBackup(db);
        await uploadDriveBackup(backupFileName(), JSON.stringify(backup), await getDeviceId(db));
        await recordBackup(db, 'drive');
      } catch (e) {
        await settingsRepo.set(db, BACKUP_KEYS.lastDriveError, e instanceof Error ? e.message : String(e)).catch(() => {});
        emitBackupStatusChange();
        throw e;
      }
    })().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/** Back up to Drive if automatic backup is on and one is due. Never throws. */
export async function maybeAutoBackup(db: SQLiteDatabase, now: Date = new Date()): Promise<boolean> {
  try {
    if (!isDriveAvailable()) return false;
    const s = await settingsRepo.all(db);
    if (s[BACKUP_KEYS.driveAuto] !== '1') return false;
    if (!autoBackupDue(now, s[BACKUP_KEYS.lastDriveBackupAt] ?? null)) return false;
    const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transactions');
    if (!row?.n) return false;
    await runDriveBackup(db);
    return true;
  } catch {
    return false; // error already recorded by runDriveBackup
  }
}

// ---- OS background task ----
export const BACKUP_TASK = 'expense-tracker-drive-backup';

// Must be defined at module scope (imported from app/_layout.tsx) so the OS can run it headless.
TaskManager.defineTask(BACKUP_TASK, async () => {
  let db: SQLiteDatabase | null = null;
  try {
    db = await openDatabaseAsync(DATABASE_NAME);
    await initDatabase(db); // the app may have been updated but not opened yet
    await maybeAutoBackup(db);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  } finally {
    await db?.closeAsync().catch(() => {});
  }
});

/** Register / unregister the daily background task to match the setting. */
export async function syncBackgroundTask(enabled: boolean): Promise<void> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(BACKUP_TASK);
    if (enabled && !registered) {
      if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return;
      // Minutes. The OS treats it as a minimum and picks a battery-friendly moment.
      await BackgroundTask.registerTaskAsync(BACKUP_TASK, { minimumInterval: 12 * 60 });
    } else if (!enabled && registered) {
      await BackgroundTask.unregisterTaskAsync(BACKUP_TASK);
    }
  } catch {
    // Background execution is best-effort; app-open / app-close triggers still work.
  }
}
