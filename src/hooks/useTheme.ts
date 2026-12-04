import { useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { useThemeMode } from '@/context/ThemeModeContext';
import { buildTheme, type Theme } from '@/theme/tokens';

/** Light / dark from the Profile setting, or the phone's setting when it is "System". */
export function useTheme(): Theme {
  const mode = useThemeMode();
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const scheme = mode === 'system' ? system : mode;
  return useMemo(() => buildTheme(scheme), [scheme]);
}
