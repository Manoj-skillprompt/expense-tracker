import { createContext, useContext } from 'react';

import type { ThemeMode } from '@/theme/tokens';

/** Provided by SettingsProvider; defaults to following the phone before settings load. */
export const ThemeModeContext = createContext<ThemeMode>('system');

export function useThemeMode(): ThemeMode {
  return useContext(ThemeModeContext);
}
