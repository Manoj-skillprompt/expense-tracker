/**
 * Local notifications only (no push): the 8 PM daily reminder and budget alerts.
 * Lazily required so a build without the native module (or the web) just skips them.
 */
import { Platform } from 'react-native';

import { t } from '@/constants/labels';

type NotificationsModule = typeof import('expo-notifications');

let N: NotificationsModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  N = Platform.OS === 'web' ? null : (require('expo-notifications') as NotificationsModule);
} catch {
  N = null;
}

const DAILY_ID = 'daily-reminder';
const CHANNEL = 'reminders';
let configured = false;

async function configure(): Promise<NotificationsModule | null> {
  if (!N) return null;
  if (!configured) {
    configured = true;
    N.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(CHANNEL, {
        name: 'Reminders & budget alerts',
        importance: N.AndroidImportance.DEFAULT,
        lightColor: '#6C4CF5',
      });
    }
  }
  return N;
}

/** Asks only if not decided yet. Returns whether notifications may be shown. */
export async function ensureNotificationPermission(ask: boolean): Promise<boolean> {
  const n = await configure();
  if (!n) return false;
  const current = await n.getPermissionsAsync();
  if (current.granted) return true;
  if (!ask || !current.canAskAgain) return false;
  return (await n.requestPermissionsAsync()).granted;
}

/** Idempotent: (re)schedules or cancels the 8:00 PM reminder. */
export async function syncDailyReminder(enabled: boolean, ask = false): Promise<boolean> {
  const n = await configure();
  if (!n) return false;
  await n.cancelScheduledNotificationAsync(DAILY_ID).catch(() => undefined);
  if (!enabled) return true;
  if (!(await ensureNotificationPermission(ask))) return false;
  await n.scheduleNotificationAsync({
    identifier: DAILY_ID,
    content: { title: t('reminder_title'), body: t('reminder_body') },
    trigger: { type: n.SchedulableTriggerInputTypes.DAILY, hour: 20, minute: 0, channelId: CHANNEL },
  });
  return true;
}

/** Shows a notification now (budget alerts). Silently skipped without permission. */
export async function notifyNow(title: string, body: string): Promise<void> {
  const n = await configure();
  if (!n || !(await ensureNotificationPermission(false))) return;
  await n.scheduleNotificationAsync({ content: { title, body }, trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null });
}
