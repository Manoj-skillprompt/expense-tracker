import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { IconButton, SettingRow, SettingsCaption, SettingsCard, Sheet, SheetOption, Toggle } from '@/components/ui';
import { t } from '@/constants/labels';
import { useDataVersion } from '@/context/DataContext';
import { useSettings } from '@/context/SettingsContext';
import { settingsRepo } from '@/db/repositories/settingsRepo';
import { useBackupStatus } from '@/hooks/useBackupStatus';
import { useTheme } from '@/hooks/useTheme';
import { BACKUP_KEYS, emitBackupStatusChange, recordBackup, runDriveBackup, syncBackgroundTask } from '@/services/autoBackup';
import { exportBackup, exportCsv, NothingToExportError, pickBackupFile, restoreBackup, SharingUnavailableError } from '@/services/backupService';
import { connectDrive, disconnectDrive, downloadDriveBackup, isDriveAvailable, listDriveBackups, type DriveFile } from '@/services/googleDrive';
import { categoryColors } from '@/theme/tokens';
import { formatAgo } from '@/utils/backupReminder';
import { describeBackup, parseBackupText, type BackupFile } from '@/utils/backupFormat';
import { formatDate } from '@/utils/bsDate';
import { goBack } from '@/utils/nav';

type Busy = 'file' | 'restore' | 'csv' | 'drive' | 'connect' | 'list' | null;

export default function BackupScreen() {
  const db = useSQLiteContext();
  const toast = useToast();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { notifyChanged } = useDataVersion();
  const { calendarMode } = useSettings();
  const status = useBackupStatus();
  const [busy, setBusy] = useState<Busy>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFile[] | null>(null);
  const driveOk = isDriveAvailable();

  // A ref, not `busy`: state hasn't updated yet when a second tap lands in the same frame,
  // and run(null, …) never set it at all.
  const running = useRef(false);
  const run = async (kind: Busy, fn: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      const msg =
        e instanceof NothingToExportError ? t('export_empty') : e instanceof SharingUnavailableError ? t('export_unavailable') : e instanceof Error ? e.message : 'Something went wrong';
      toast(msg, { tone: 'error' });
    } finally {
      running.current = false;
      setBusy(null);
    }
  };

  const askRestore = (backup: BackupFile) =>
    Alert.alert(t('restore_title'), `${describeBackup(backup)} · ${formatDate(backup.exportedAt, calendarMode)}`, [
      { text: t('cancel'), style: 'cancel' },
      { text: t('restore_merge'), onPress: () => void doRestore(backup, 'merge') },
      {
        text: t('restore_replace'),
        style: 'destructive',
        onPress: () =>
          Alert.alert(t('restore_replace'), t('restore_replace_confirm'), [
            { text: t('cancel'), style: 'cancel' },
            { text: t('restore_replace'), style: 'destructive', onPress: () => void doRestore(backup, 'replace') },
          ]),
      },
    ]);

  const doRestore = (backup: BackupFile, mode: 'merge' | 'replace') =>
    run('restore', async () => {
      const r = await restoreBackup(db, backup, mode);
      notifyChanged();
      toast(mode === 'merge' ? `${t('restore_done')} · ${r.transactionsAdded} new` : t('restore_done'));
    });

  const backupFile = () =>
    run('file', async () => {
      await exportBackup(db, t('backup_file'));
      // The share sheet resolves the same way whether the file was saved or the sheet was
      // dismissed, so ask before treating it as a backup (it silences the reminder).
      Alert.alert(t('backup_file_confirm'), t('backup_file_confirm_sub'), [
        { text: t('backup_file_no'), style: 'cancel' },
        { text: t('backup_file_yes'), onPress: () => void recordBackup(db, 'file').catch(() => undefined) },
      ]);
    });

  const restoreFile = () =>
    run('restore', async () => {
      const res = await pickBackupFile();
      if (!res) return;
      if (!res.ok) {
        toast(`${t('restore_invalid')}: ${res.error}`, { tone: 'error' });
        return;
      }
      askRestore(res.backup);
    });

  const connect = () =>
    run('connect', async () => {
      const email = await connectDrive();
      if (!email) return;
      await settingsRepo.set(db, BACKUP_KEYS.driveEmail, email);
      await settingsRepo.set(db, BACKUP_KEYS.driveAuto, '1');
      await syncBackgroundTask(true);
      emitBackupStatusChange();
      await runDriveBackup(db);
      toast(t('drive_done'));
    });

  const setAuto = (on: boolean) =>
    run(null, async () => {
      await settingsRepo.set(db, BACKUP_KEYS.driveAuto, on ? '1' : '0');
      await syncBackgroundTask(on);
      emitBackupStatusChange();
    });

  const backupNow = () =>
    run('drive', async () => {
      await runDriveBackup(db);
      toast(t('drive_done'));
    });

  const openDriveList = () =>
    run('list', async () => {
      const files = await listDriveBackups();
      if (files.length === 0) {
        toast(t('drive_none'), { tone: 'info' });
        return;
      }
      setDriveFiles(files);
    });

  const restoreFromDrive = (f: DriveFile) => {
    setDriveFiles(null);
    void run('restore', async () => {
      const res = parseBackupText(await downloadDriveBackup(f.id));
      if (!res.ok) {
        toast(`${t('restore_invalid')}: ${res.error}`, { tone: 'error' });
        return;
      }
      askRestore(res.backup);
    });
  };

  const disconnect = () =>
    Alert.alert(t('drive_disconnect'), t('drive_disconnect_confirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('drive_disconnect'),
        style: 'destructive',
        onPress: () =>
          void run(null, async () => {
            await disconnectDrive().catch(() => undefined);
            await settingsRepo.set(db, BACKUP_KEYS.driveEmail, '');
            await settingsRepo.set(db, BACKUP_KEYS.driveAuto, '0');
            await syncBackgroundTask(false);
            emitBackupStatusChange();
          }),
      },
    ]);

  const spinner = (k: Busy) => (busy === k ? <ActivityIndicator color={colors.primary} /> : undefined);
  const lastKind = status.lastBackupKind === 'drive' ? 'Google Drive' : status.lastBackupKind === 'file' ? 'file' : '';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12 }}>
      <View style={[styles.header, { paddingHorizontal: 20 }]}>
        <IconButton icon="chevronLeft" label={t('a11y_back')} onPress={() => goBack()} />
        <Txt size={17} weight={800} accessibilityRole="header">
          {t('backup_title')}
        </Txt>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 14, gap: 14, paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
        {/* Status */}
        <View style={[styles.status, { backgroundColor: colors.inkCard }]}>
          <View style={[styles.deco, { backgroundColor: colors.inkCardDeco }]} />
          <View style={[styles.statusIcon, { backgroundColor: status.lastBackupAt ? colors.okPillBg : colors.sun }]}>
            <Icon name={status.lastBackupAt ? 'check' : 'cloud'} size={24} strokeWidth={2.4} color={status.lastBackupAt ? colors.okPillFg : colors.inkCard} />
          </View>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt size={13} weight={600} color={colors.inkCardMuted}>
              {t('last_backup')}
            </Txt>
            <Txt display size={22} weight={800} color={colors.onPrimary}>
              {status.lastBackupAt ? formatAgo(status.lastBackupAt) : 'Never'}
            </Txt>
            <Txt size={12} color={colors.inkCardMuted}>
              {status.lastBackupAt ? `To ${lastKind} · ${status.transactionCount} entries on this phone` : `${status.transactionCount} entries live only on this phone`}
            </Txt>
          </View>
        </View>

        <SettingsCaption>This phone</SettingsCaption>
        <SettingsCard>
          <SettingRow icon="upload" iconBg={colors.primarySoft} iconFg={colors.primarySoftText} title={t('backup_file')} sub={t('backup_file_sub')} onPress={() => void backupFile()} right={spinner('file')} />
          <SettingRow icon="download" iconBg={categoryColors.health.bg} iconFg={categoryColors.health.fg} title={t('restore_file')} sub={t('restore_file_sub')} onPress={() => void restoreFile()} right={spinner('restore')} />
          <SettingRow
            icon="grid"
            iconBg={categoryColors.transport.bg}
            iconFg={categoryColors.transport.fg}
            title={t('export_csv')}
            sub={t('export_csv_sub')}
            onPress={() => void run('csv', () => exportCsv(db, t('export_csv')))}
            right={spinner('csv')}
            last
          />
        </SettingsCard>

        <SettingsCaption>{t('drive_title')}</SettingsCaption>
        <SettingsCard>
          {!driveOk ? (
            <SettingRow icon="cloud" iconBg={categoryColors.home.bg} iconFg={categoryColors.home.fg} title={t('drive_title')} sub={t('drive_unavailable')} last />
          ) : !status.driveEmail ? (
            <SettingRow icon="cloud" iconBg={categoryColors.home.bg} iconFg={categoryColors.home.fg} title={t('drive_connect')} sub="Free · private app folder · automatic" onPress={() => void connect()} right={spinner('connect')} last />
          ) : (
            <>
              <SettingRow icon="cloud" iconBg={categoryColors.home.bg} iconFg={categoryColors.home.fg} title={t('drive_connected')} sub={status.driveEmail} />
              <SettingRow
                icon="cycle"
                iconBg={categoryColors.groceries.bg}
                iconFg={categoryColors.groceries.fg}
                title={t('drive_auto')}
                sub={status.lastDriveBackupAt ? `Last: ${formatAgo(status.lastDriveBackupAt)}` : undefined}
                right={<Toggle value={status.driveAuto} onChange={(v) => void setAuto(v)} label={t('drive_auto')} />}
              />
              <SettingRow icon="upload" iconBg={colors.primarySoft} iconFg={colors.primarySoftText} title={t('drive_now')} onPress={() => void backupNow()} right={spinner('drive')} />
              <SettingRow icon="download" iconBg={categoryColors.health.bg} iconFg={categoryColors.health.fg} title={t('drive_restore')} onPress={() => void openDriveList()} right={spinner('list')} />
              <SettingRow icon="logout" iconBg={colors.overPillBg} iconFg={colors.overPillFg} title={t('drive_disconnect')} danger onPress={disconnect} last />
            </>
          )}
        </SettingsCard>
        {status.driveEmail && status.lastDriveError ? (
          <View style={[styles.error, { backgroundColor: colors.overPillBg }]}>
            <Icon name="alert" size={18} color={colors.overPillFg} />
            <Txt size={13} weight={600} color={colors.overPillFg} style={{ flex: 1 }}>
              Last Drive backup failed: {status.lastDriveError}
            </Txt>
          </View>
        ) : null}
        <Txt size={12} lineHeight={18} color={colors.muted} style={{ paddingHorizontal: 4 }}>
          {t('drive_hint')}
        </Txt>
      </ScrollView>

      <Sheet visible={!!driveFiles} onClose={() => setDriveFiles(null)} title={t('drive_pick')}>
        {driveFiles?.map((f) => (
          <SheetOption key={f.id} label={formatDate(f.modifiedTime, calendarMode)} sub={`${formatAgo(f.modifiedTime)} · ${f.name}`} onPress={() => restoreFromDrive(f)} />
        ))}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  status: { borderRadius: 28, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 16, overflow: 'hidden' },
  deco: { position: 'absolute', width: 120, height: 120, borderRadius: 60, right: -30, bottom: -50 },
  statusIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  error: { borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
});
