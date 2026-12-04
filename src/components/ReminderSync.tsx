import { useEffect } from 'react';

import { useSettings } from '@/context/SettingsContext';
import { syncDailyReminder } from '@/services/notifications';

/** Keeps the scheduled 8 PM reminder in step with the setting (e.g. after a reinstall). */
export function ReminderSync() {
  const { loaded, dailyReminder } = useSettings();
  useEffect(() => {
    if (loaded) void syncDailyReminder(dailyReminder).catch(() => undefined);
  }, [loaded, dailyReminder]);
  return null;
}
