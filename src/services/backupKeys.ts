/** app_settings keys for backup state. These describe THIS device, so they are never exported or overwritten by a restore. */
export const BACKUP_KEYS = {
  lastBackupAt: 'last_backup_at',
  lastBackupKind: 'last_backup_kind',
  snoozeUntil: 'backup_reminder_snooze_until',
  driveAuto: 'drive_auto_backup',
  driveEmail: 'drive_account_email',
  lastDriveBackupAt: 'last_drive_backup_at',
  lastDriveError: 'last_drive_error',
  /** Random id of this install: tags its Drive files so phones on one account don't overwrite each other. */
  deviceId: 'device_id',
} as const;

/** Device-only settings: backup state above, plus the seed marker (so a restore re-checks defaults). */
/**
 * Never exported or overwritten by a restore: they describe THIS phone
 * (scheduled notifications, onboarding, alerts already shown here).
 */
export const DEVICE_ONLY_SETTING_KEYS: readonly string[] = [
  ...Object.values(BACKUP_KEYS),
  'seed_version',
  'onboarded',
  'daily_reminder',
  'budget_alerts_sent',
];
