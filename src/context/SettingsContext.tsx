import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ThemeModeContext } from '@/context/ThemeModeContext';

import { useDataVersion } from '@/context/DataContext';
import { settingsRepo } from '@/db/repositories/settingsRepo';
import type { ThemeMode } from '@/theme/tokens';
import type { CalendarMode } from '@/utils/bsDate';
import { clampCycleDay } from '@/utils/payCycle';

interface SettingsValue {
  calendarMode: CalendarMode;
  setCalendarMode: (mode: CalendarMode) => void;
  /** 1–28: day of the month (in the active calendar) the budget cycle starts. */
  cycleStartDay: number;
  setCycleStartDay: (day: number) => void;
  /** Ledger shown on the Dashboard and used for new entries; null = default ledger. */
  activeLedgerId: string | null;
  setActiveLedgerId: (id: string) => void;
  /** False until the first read from SQLite (keeps the splash up). */
  loaded: boolean;
  onboarded: boolean;
  setOnboarded: (v: boolean) => void;
  /** Shown on Home/Profile; empty = "Friend". */
  userName: string;
  setUserName: (v: string) => void;
  quickSave: boolean;
  setQuickSave: (v: boolean) => void;
  dailyReminder: boolean;
  setDailyReminder: (v: boolean) => void;
  voiceLanguage: VoiceLanguage;
  setVoiceLanguage: (v: VoiceLanguage) => void;
  themeMode: ThemeMode;
  setThemeMode: (v: ThemeMode) => void;
}

export type VoiceLanguage = 'en-US' | 'ne-NP';

const SettingsContext = createContext<SettingsValue | null>(null);

export const SETTING_KEYS = {
  calendar: 'calendar_mode',
  cycleStartDay: 'cycle_start_day',
  activeLedger: 'active_ledger_id',
  onboarded: 'onboarded',
  userName: 'user_name',
  quickSave: 'quick_save',
  dailyReminder: 'daily_reminder',
  voiceLanguage: 'voice_language',
  themeMode: 'theme_mode',
} as const;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  // A restore bumps the data version; re-read settings then too.
  const { version } = useDataVersion();
  const [calendarMode, setMode] = useState<CalendarMode>('BS');
  const [cycleStartDay, setCycleDay] = useState(1);
  const [activeLedgerId, setLedger] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [onboarded, setOnb] = useState(false);
  const [userName, setName] = useState('');
  const [quickSave, setQuick] = useState(false);
  const [dailyReminder, setReminder] = useState(false);
  const [voiceLanguage, setLang] = useState<VoiceLanguage>('en-US');
  const [themeMode, setTheme] = useState<ThemeMode>('system');

  useEffect(() => {
    let alive = true;
    settingsRepo.all(db).then((s) => {
      if (!alive) return;
      const cal = s[SETTING_KEYS.calendar];
      if (cal === 'AD' || cal === 'BS') setMode(cal);
      setCycleDay(clampCycleDay(s[SETTING_KEYS.cycleStartDay]));
      setLedger(s[SETTING_KEYS.activeLedger] ?? null);
      setOnb(s[SETTING_KEYS.onboarded] === '1');
      setName(s[SETTING_KEYS.userName] ?? '');
      setQuick(s[SETTING_KEYS.quickSave] === '1');
      setReminder(s[SETTING_KEYS.dailyReminder] === '1');
      setLang(s[SETTING_KEYS.voiceLanguage] === 'ne-NP' ? 'ne-NP' : 'en-US');
      const tm = s[SETTING_KEYS.themeMode];
      setTheme(tm === 'light' || tm === 'dark' ? tm : 'system');
      setLoaded(true);
    }, () => setLoaded(true));
    return () => {
      alive = false;
    };
  }, [db, version]);

  const setCalendarMode = useCallback(
    (mode: CalendarMode) => {
      setMode(mode);
      void settingsRepo.set(db, SETTING_KEYS.calendar, mode);
    },
    [db],
  );

  const setCycleStartDay = useCallback(
    (day: number) => {
      const d = clampCycleDay(day);
      setCycleDay(d);
      void settingsRepo.set(db, SETTING_KEYS.cycleStartDay, String(d));
    },
    [db],
  );

  const setActiveLedgerId = useCallback(
    (id: string) => {
      setLedger(id);
      void settingsRepo.set(db, SETTING_KEYS.activeLedger, id);
    },
    [db],
  );

  // Simple persisted settings: update state at once, write in the background.
  const persist = useCallback(
    <T,>(set: (v: T) => void, key: string, encode: (v: T) => string) =>
      (v: T) => {
        set(v);
        void settingsRepo.set(db, key, encode(v));
      },
    [db],
  );
  const flag = (v: boolean) => (v ? '1' : '0');
  const same = (v: string) => v;
  const setters = useMemo(
    () => ({
      setOnboarded: persist(setOnb, SETTING_KEYS.onboarded, flag),
      setUserName: persist(setName, SETTING_KEYS.userName, (v: string) => v.trim()),
      setQuickSave: persist(setQuick, SETTING_KEYS.quickSave, flag),
      setDailyReminder: persist(setReminder, SETTING_KEYS.dailyReminder, flag),
      setVoiceLanguage: persist<VoiceLanguage>(setLang, SETTING_KEYS.voiceLanguage, same),
      setThemeMode: persist<ThemeMode>(setTheme, SETTING_KEYS.themeMode, same),
    }),
    [persist],
  );

  const value = useMemo(
    () => ({
      calendarMode, setCalendarMode, cycleStartDay, setCycleStartDay, activeLedgerId, setActiveLedgerId,
      loaded, onboarded, userName, quickSave, dailyReminder, voiceLanguage, themeMode, ...setters,
    }),
    [calendarMode, setCalendarMode, cycleStartDay, setCycleStartDay, activeLedgerId, setActiveLedgerId,
      loaded, onboarded, userName, quickSave, dailyReminder, voiceLanguage, themeMode, setters],
  );
  return (
    <SettingsContext.Provider value={value}>
      <ThemeModeContext.Provider value={themeMode}>{children}</ThemeModeContext.Provider>
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}
