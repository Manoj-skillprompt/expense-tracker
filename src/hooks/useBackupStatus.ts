import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useDataVersion } from '@/context/DataContext';
import { settingsRepo } from '@/db/repositories/settingsRepo';
import { onBackupStatusChange } from '@/services/autoBackup';
import { BACKUP_KEYS } from '@/services/backupKeys';

export interface BackupStatus {
  loaded: boolean;
  transactionCount: number;
  lastBackupAt: string | null;
  lastBackupKind: 'file' | 'drive' | null;
  snoozeUntil: string | null;
  driveAuto: boolean;
  driveEmail: string | null;
  lastDriveBackupAt: string | null;
  lastDriveError: string | null;
}

const EMPTY: BackupStatus = {
  loaded: false,
  transactionCount: 0,
  lastBackupAt: null,
  lastBackupKind: null,
  snoozeUntil: null,
  driveAuto: false,
  driveEmail: null,
  lastDriveBackupAt: null,
  lastDriveError: null,
};

/** Backup state from app_settings. Two tiny queries; refreshes on data changes, backups and app resume. */
export function useBackupStatus(): BackupStatus {
  const db = useSQLiteContext();
  const { version } = useDataVersion();
  const [tick, setTick] = useState(0);
  const [status, setStatus] = useState<BackupStatus>(EMPTY);

  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const off = onBackupStatusChange(bump);
    // A background-task backup may have run while we were away.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && bump());
    return () => {
      off();
      sub.remove();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([settingsRepo.all(db), db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM transactions')]).then(
      ([s, row]) => {
        if (!alive) return;
        const kind = s[BACKUP_KEYS.lastBackupKind];
        setStatus({
          loaded: true,
          transactionCount: row?.n ?? 0,
          lastBackupAt: s[BACKUP_KEYS.lastBackupAt] || null,
          lastBackupKind: kind === 'file' || kind === 'drive' ? kind : null,
          snoozeUntil: s[BACKUP_KEYS.snoozeUntil] || null,
          driveAuto: s[BACKUP_KEYS.driveAuto] === '1',
          driveEmail: s[BACKUP_KEYS.driveEmail] || null,
          lastDriveBackupAt: s[BACKUP_KEYS.lastDriveBackupAt] || null,
          lastDriveError: s[BACKUP_KEYS.lastDriveError] || null,
        });
      },
    );
    return () => {
      alive = false;
    };
  }, [db, version, tick]);

  return status;
}
