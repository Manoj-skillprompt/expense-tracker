import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { IconButton, PrimaryButton, Pressy, SettingRow, SettingsCaption, SettingsCard, Sheet, SheetOption, Toggle } from '@/components/ui';
import { t } from '@/constants/labels';
import { useDataVersion } from '@/context/DataContext';
import { useSettings, type VoiceLanguage } from '@/context/SettingsContext';
import { ledgerRepo } from '@/db/repositories/ledgerRepo';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import { useBackupStatus } from '@/hooks/useBackupStatus';
import { useQuery } from '@/hooks/useQuery';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { exportCsv, NothingToExportError, SharingUnavailableError } from '@/services/backupService';
import { syncDailyReminder } from '@/services/notifications';
import { categoryColors, type ThemeMode } from '@/theme/tokens';
import { formatAgo } from '@/utils/backupReminder';
import { goBack } from '@/utils/nav';
import { MAX_CYCLE_DAY, ordinal } from '@/utils/payCycle';
import { dayStreak } from '@/utils/streak';

type SheetKind = 'name' | 'voice' | 'theme' | 'calendar' | 'cycle' | 'ledgers' | null;

const THEME_LABEL: Record<ThemeMode, string> = { system: t('theme_system'), dark: t('theme_dark'), light: t('theme_light') };

export default function ProfileScreen() {
  const db = useSQLiteContext();
  const toast = useToast();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSettings();
  const { activeLedger, ledgers } = useReferenceData();
  const backup = useBackupStatus();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [exporting, setExporting] = useState(false);

  const { data: stats } = useQuery((d) => transactionRepo.stats(d), []);
  const name = s.userName.trim() || t('default_name');
  const voicePct = stats && stats.count > 0 ? Math.round((stats.voiceCount / stats.count) * 100) : 0;
  const streak = stats ? dayStreak(stats.dates) : 0;

  const toggleReminder = async (on: boolean) => {
    s.setDailyReminder(on);
    if (!on) {
      await syncDailyReminder(false);
      return;
    }
    const ok = await syncDailyReminder(true, true);
    if (!ok) {
      s.setDailyReminder(false);
      toast(t('notif_permission'), { tone: 'error' });
    } else {
      toast('Reminder set for 8:00 PM');
    }
  };

  const doExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportCsv(db, t('data_export'));
    } catch (e) {
      toast(e instanceof NothingToExportError ? t('export_empty') : e instanceof SharingUnavailableError ? t('export_unavailable') : 'Export failed', { tone: 'error' });
    } finally {
      setExporting(false);
    }
  };

  const logOut = () =>
    Alert.alert(t('log_out'), t('log_out_confirm'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('log_out'), style: 'destructive', onPress: () => s.setOnboarded(false) },
    ]);

  const backupValue = backup.lastBackupAt ? formatAgo(backup.lastBackupAt) : backup.driveEmail ? 'On' : 'Never';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12 }}>
      <View style={[styles.header, { paddingHorizontal: 20 }]}>
        <IconButton icon="chevronLeft" label={t('a11y_back')} onPress={() => goBack()} />
        <Txt size={17} weight={800} accessibilityRole="header">
          {t('profile_title')}
        </Txt>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 14, gap: 14, paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
        {/* Pink card */}
        <View style={[styles.card, { backgroundColor: colors.profileCard }]}>
          <View style={[styles.deco, { backgroundColor: colors.sunDeep }]} />
          <View style={styles.cardTop}>
            <View style={[styles.avatar, { backgroundColor: colors.inkCard }]}>
              <Txt display size={26} weight={800} color={colors.sun}>
                {name.charAt(0).toUpperCase()}
              </Txt>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt display size={22} weight={800} color={colors.profileName} numberOfLines={1}>
                {name}
              </Txt>
              <Txt size={13} weight={600} color={colors.profileSub} numberOfLines={1}>
                {backup.driveEmail ?? t('profile_local')}
              </Txt>
            </View>
            <Pressy onPress={() => setSheet('name')} accessibilityLabel={t('profile_edit')} style={[styles.edit, { backgroundColor: colors.onPrimary }]}>
              <Icon name="pencilSmall" size={18} color={colors.inkCard} />
            </Pressy>
          </View>
          <View style={styles.stats}>
            <Stat value={String(stats?.count ?? 0)} label={t('stat_entries')} />
            <Stat value={`${voicePct}%`} label={t('stat_voice')} />
            <Stat value={`${streak} ${streak === 1 ? 'day' : 'days'}`} label={t('stat_streak')} />
          </View>
        </View>

        <SettingsCaption>{t('sec_preferences')}</SettingsCaption>
        <SettingsCard>
          <SettingRow icon="cash" iconBg={categoryColors.health.bg} iconFg={categoryColors.health.fg} title={t('pref_currency')} value="NPR · Rs" onPress={() => toast(t('currency_only'), { tone: 'info' })} />
          <SettingRow
            icon="mic"
            iconBg={categoryColors.fun.bg}
            iconFg={categoryColors.fun.fg}
            title={t('pref_voice_lang')}
            value={s.voiceLanguage === 'ne-NP' ? t('voice_lang_ne') : t('voice_lang_en')}
            onPress={() => setSheet('voice')}
          />
          <SettingRow
            icon="bolt"
            iconBg={categoryColors.food.bg}
            iconFg={categoryColors.food.fg}
            title={t('pref_quick_save')}
            sub={t('pref_quick_save_sub')}
            right={<Toggle value={s.quickSave} onChange={s.setQuickSave} label={t('pref_quick_save')} />}
          />
          <SettingRow
            icon="bell"
            iconBg={categoryColors.bills.bg}
            iconFg={categoryColors.bills.fg}
            title={t('pref_reminder')}
            sub={t('pref_reminder_sub')}
            right={<Toggle value={s.dailyReminder} onChange={(v) => void toggleReminder(v)} label={t('pref_reminder')} />}
          />
          <SettingRow icon="moon" iconBg={colors.inkCard} iconFg={colors.sun} title={t('pref_dark')} value={THEME_LABEL[s.themeMode]} onPress={() => setSheet('theme')} last />
        </SettingsCard>

        <SettingsCaption>{t('sec_money')}</SettingsCaption>
        <SettingsCard>
          <SettingRow
            icon="calendar"
            iconBg={categoryColors.transport.bg}
            iconFg={categoryColors.transport.fg}
            title={t('pref_calendar')}
            value={s.calendarMode === 'BS' ? 'B.S.' : 'A.D.'}
            onPress={() => setSheet('calendar')}
          />
          <SettingRow
            icon="cycle"
            iconBg={categoryColors.groceries.bg}
            iconFg={categoryColors.groceries.fg}
            title={t('pref_cycle')}
            value={s.cycleStartDay === 1 ? 'Calendar month' : `From the ${ordinal(s.cycleStartDay)}`}
            onPress={() => setSheet('cycle')}
          />
          <SettingRow icon="book" iconBg={colors.primarySoft} iconFg={colors.primarySoftText} title={t('pref_ledgers')} value={activeLedger?.name} onPress={() => setSheet('ledgers')} last />
        </SettingsCard>

        <SettingsCaption>{t('sec_data')}</SettingsCaption>
        <SettingsCard>
          <SettingRow icon="grid" iconBg={categoryColors.shopping.bg} iconFg={categoryColors.shopping.fg} title={t('data_categories')} onPress={() => router.push('/categories')} />
          <SettingRow icon="download" iconBg={categoryColors.transport.bg} iconFg={categoryColors.transport.fg} title={t('data_export')} value={exporting ? '…' : undefined} onPress={() => void doExport()} />
          <SettingRow icon="cloud" iconBg={categoryColors.home.bg} iconFg={categoryColors.home.fg} title={t('data_backup')} value={backupValue} onPress={() => router.push('/backup')} last />
        </SettingsCard>

        <Pressy onPress={logOut} style={[styles.logout, { backgroundColor: colors.overPillBg }]}>
          <Icon name="logout" size={18} strokeWidth={2.2} color={colors.overPillFg} />
          <Txt size={15} weight={800} color={colors.overPillFg}>
            {t('log_out')}
          </Txt>
        </Pressy>
      </ScrollView>

      <NameSheet visible={sheet === 'name'} value={s.userName} onSave={s.setUserName} onClose={() => setSheet(null)} />
      <Sheet visible={sheet === 'voice'} onClose={() => setSheet(null)} title={t('pref_voice_lang')}>
        {(['en-US', 'ne-NP'] as VoiceLanguage[]).map((l) => (
          <SheetOption
            key={l}
            label={l === 'en-US' ? t('voice_lang_en') : t('voice_lang_ne')}
            sub={l === 'ne-NP' ? 'Numbers in Devanagari and romanised words (hajar, lakh) work' : undefined}
            selected={s.voiceLanguage === l}
            onPress={() => {
              s.setVoiceLanguage(l);
              setSheet(null);
            }}
          />
        ))}
      </Sheet>
      <Sheet visible={sheet === 'theme'} onClose={() => setSheet(null)} title={t('pref_dark')}>
        {(['system', 'light', 'dark'] as ThemeMode[]).map((m) => (
          <SheetOption
            key={m}
            label={m === 'system' ? 'Match phone' : m === 'dark' ? 'Dark' : 'Light'}
            sub={m === 'system' ? 'Follows your phone’s setting' : undefined}
            selected={s.themeMode === m}
            onPress={() => {
              s.setThemeMode(m);
              setSheet(null);
            }}
          />
        ))}
      </Sheet>
      <Sheet visible={sheet === 'calendar'} onClose={() => setSheet(null)} title={t('pref_calendar')}>
        {(['BS', 'AD'] as const).map((m) => (
          <SheetOption
            key={m}
            label={m === 'BS' ? t('cal_bs') : t('cal_ad')}
            selected={s.calendarMode === m}
            onPress={() => {
              s.setCalendarMode(m);
              setSheet(null);
            }}
          />
        ))}
      </Sheet>
      <CycleSheet visible={sheet === 'cycle'} value={s.cycleStartDay} onPick={s.setCycleStartDay} onClose={() => setSheet(null)} />
      <LedgersSheet visible={sheet === 'ledgers'} onClose={() => setSheet(null)} activeId={activeLedger?.id ?? null} onPick={s.setActiveLedgerId} count={ledgers.length} />
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surface }]}>
      <Txt size={18} weight={800} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Txt>
      <Txt size={11} weight={600} color={colors.muted}>
        {label}
      </Txt>
    </View>
  );
}

function NameSheet({ visible, value, onSave, onClose }: { visible: boolean; value: string; onSave: (v: string) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const [text, setText] = useState(value);
  const [was, setWas] = useState(false);
  if (visible !== was) {
    setWas(visible);
    if (visible) setText(value);
  }
  const done = () => {
    onSave(text.trim());
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('profile_edit')} scroll={false}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={t('profile_name')}
        placeholderTextColor={colors.muted}
        autoFocus
        maxLength={40}
        autoCapitalize="words"
        returnKeyType="done"
        onSubmitEditing={done}
        accessibilityLabel={t('profile_name')}
        style={[styles.input, { backgroundColor: colors.surface, color: colors.ink, fontFamily: 'PlusJakartaSans_700Bold' }]}
      />
      <PrimaryButton label={t('save')} icon="check" onPress={done} />
    </Sheet>
  );
}

function CycleSheet({ visible, value, onPick, onClose }: { visible: boolean; value: number; onPick: (d: number) => void; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('pref_cycle_pick')}>
      <Txt size={13} color={colors.muted}>
        Budgets, Home and Insights count from this day each month — set it to your payday.
      </Txt>
      <View style={styles.days}>
        {Array.from({ length: MAX_CYCLE_DAY }, (_, i) => i + 1).map((d) => {
          const on = d === value;
          return (
            <Pressy
              key={d}
              onPress={() => {
                onPick(d);
                onClose();
              }}
              accessibilityState={{ selected: on }}
              accessibilityLabel={ordinal(d)}
              style={[styles.day, { backgroundColor: on ? colors.primary : colors.surface }]}>
              <Txt display size={16} weight={800} color={on ? colors.onPrimary : colors.ink}>
                {d}
              </Txt>
            </Pressy>
          );
        })}
      </View>
    </Sheet>
  );
}

function LedgersSheet({ visible, onClose, activeId, onPick, count }: { visible: boolean; onClose: () => void; activeId: string | null; onPick: (id: string) => void; count: number }) {
  const db = useSQLiteContext();
  const toast = useToast();
  const { colors } = useTheme();
  const { notifyChanged } = useDataVersion();
  const { ledgers } = useReferenceData();
  const [text, setText] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const saving = useRef(false);
  // The sheet stays mounted while hidden: start fresh each time it opens, so a rename
  // abandoned last time doesn't turn the next "add" into a rename.
  const [was, setWas] = useState(visible);
  if (visible !== was) {
    setWas(visible);
    if (visible) {
      setText('');
      setRenaming(null);
    }
  }

  const submit = async () => {
    const name = text.trim();
    if (!name || saving.current) return;
    saving.current = true;
    try {
      if (renaming) await ledgerRepo.rename(db, renaming, name);
      else onPick((await ledgerRepo.create(db, name)).id);
      setText('');
      setRenaming(null);
      notifyChanged();
      toast(t('ledger_saved'));
    } catch {
      toast('Could not save that name', { tone: 'error' });
    } finally {
      saving.current = false;
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('pref_ledgers')}>
      <Txt size={13} color={colors.muted}>
        Keep separate books, e.g. Personal and Work. Home, Insights and Budgets show the selected one. ({count})
      </Txt>
      {ledgers.map((l) => (
        <SheetOption
          key={l.id}
          label={l.name}
          sub={l.isDefault ? t('ledger_default') : undefined}
          selected={l.id === activeId}
          onPress={() => onPick(l.id)}
          leading={
            <Pressy
              hitSlop={8}
              onPress={() => {
                setRenaming(l.id);
                setText(l.name);
              }}
              accessibilityLabel={`Rename ${l.name}`}
              style={[styles.lead, { backgroundColor: colors.primarySoft }]}>
              <Icon name="pencilSmall" size={16} color={colors.primarySoftText} />
            </Pressy>
          }
        />
      ))}
      <View style={styles.addRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={renaming ? 'New name' : t('ledger_new')}
          placeholderTextColor={colors.muted}
          maxLength={30}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          accessibilityLabel={renaming ? 'New name' : t('ledger_new')}
          style={[styles.input, { flex: 1, backgroundColor: colors.surface, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold' }]}
        />
        <Pressy onPress={() => void submit()} style={[styles.addBtn, { backgroundColor: colors.primary }]} accessibilityLabel={renaming ? t('save') : t('ledger_add')}>
          <Icon name={renaming ? 'check' : 'plus'} size={22} strokeWidth={2.6} color={colors.onPrimary} />
        </Pressy>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  card: { borderRadius: 28, padding: 18, gap: 14, overflow: 'hidden' },
  deco: { position: 'absolute', width: 140, height: 140, borderRadius: 70, right: -40, top: -60 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  edit: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 16, padding: 10, gap: 2 },
  logout: { height: 50, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  input: { height: 56, borderRadius: 18, paddingHorizontal: 16, fontSize: 16 },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  lead: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  addBtn: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
