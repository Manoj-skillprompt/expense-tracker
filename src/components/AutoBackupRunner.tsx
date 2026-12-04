import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { settingsRepo } from '@/db/repositories/settingsRepo';
import { maybeAutoBackup, syncBackgroundTask } from '@/services/autoBackup';
import { BACKUP_KEYS } from '@/services/backupKeys';

/** Delay after launch so the first screen renders and settles before any backup work. */
const STARTUP_DELAY_MS = 5000;

/** Invisible: triggers the (rate-limited) automatic Drive backup on app open and app close. */
export function AutoBackupRunner() {
  const db = useSQLiteContext();

  useEffect(() => {
    const timer = setTimeout(() => {
      void maybeAutoBackup(db);
      // Keep the OS task in step with the setting (e.g. after a reinstall or restore).
      void settingsRepo.get(db, BACKUP_KEYS.driveAuto).then((v) => syncBackgroundTask(v === '1'));
    }, STARTUP_DELAY_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') void maybeAutoBackup(db);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [db]);

  return null;
}
