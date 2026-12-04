import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import { useSettings } from '@/context/SettingsContext';
import { formatDate, localYmd } from '@/utils/bsDate';
import { cycleRange, formatCycleRange, type CycleRange } from '@/utils/payCycle';

/** Today's local date, refreshed when the app comes back to the foreground (so "today" rolls over). */
export function useToday(): string {
  const [today, setToday] = useState(() => localYmd(new Date()));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setToday(localYmd(new Date()));
    });
    return () => sub.remove();
  }, []);
  return today;
}

/** The current budget cycle (calendar month or custom start day, B.S. or A.D.). */
export function useCycle(): CycleRange & { label: string; todayLabel: string; daysLeft: number } {
  const { calendarMode, cycleStartDay } = useSettings();
  const today = useToday();
  return useMemo(() => {
    const now = new Date();
    const r = cycleRange(now, calendarMode, cycleStartDay);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const daysLeft = Math.max(0, Math.round((r.end.getTime() - startOfToday.getTime()) / 86_400_000));
    return { ...r, label: formatCycleRange(r, calendarMode), todayLabel: formatDate(now, calendarMode), daysLeft };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendarMode, cycleStartDay, today]);
}
