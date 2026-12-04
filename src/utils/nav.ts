import { router } from 'expo-router';

/** Back if there is a screen behind this one; otherwise Home (web refresh / deep link). */
export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
