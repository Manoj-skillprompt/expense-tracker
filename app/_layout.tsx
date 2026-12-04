import { BricolageGrotesque_600SemiBold, BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Suspense, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AutoBackupRunner } from '@/components/AutoBackupRunner';
import { BudgetWatcher } from '@/components/BudgetWatcher';
import { ReminderSync } from '@/components/ReminderSync';
import { ToastHost, ToastProvider } from '@/components/Toast';
import { DataProvider } from '@/context/DataContext';
import { ReferenceDataProvider } from '@/context/ReferenceDataContext';
import { SettingsProvider, useSettings } from '@/context/SettingsContext';
import { DATABASE_NAME, initDatabase } from '@/db/client';
import { useTheme } from '@/hooks/useTheme';
// Defines the background backup task at module scope (required by expo-task-manager).
import '@/services/autoBackup';

void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 250, fade: true });

/** Shown (under the native splash) while SQLite opens. */
function Blank() {
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.primary }} />;
}

function AppStack() {
  const theme = useTheme();
  const { colors } = theme;
  const { loaded, onboarded } = useSettings();

  useEffect(() => {
    if (loaded) SplashScreen.hide();
  }, [loaded]);

  const navTheme = useMemo(() => {
    const base = theme.scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, primary: colors.primary, background: colors.bg, card: colors.surface, text: colors.ink, border: colors.divider },
    };
  }, [theme.scheme, colors]);

  if (!loaded) return <Blank />;

  // JS-animated full-screen "modals" (slide up) instead of native modals, so the
  // single root <ToastHost> draws above every screen on iOS too.
  const sheet = { animation: 'slide_from_bottom', gestureDirection: 'vertical' } as const;

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={theme.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={!onboarded}>
          <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="voice" options={{ ...sheet, contentStyle: { backgroundColor: colors.primaryDeep } }} />
          <Stack.Screen name="confirm" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="add" options={sheet} />
          <Stack.Screen name="profile" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="categories" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="backup" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
      </Stack>
      <ToastHost />
      {onboarded ? <AutoBackupRunner /> : null}
      {onboarded ? <BudgetWatcher /> : null}
      <ReminderSync />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_800ExtraBold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  // Keep the splash up until fonts are in (or failed: system fonts are an acceptable fallback).
  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Suspense fallback={<Blank />}>
          {/* Opens the DB, runs migrations + seed before any screen renders. */}
          <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase} useSuspense>
            <DataProvider>
              <SettingsProvider>
                <ReferenceDataProvider>
                  <ToastProvider>
                    <AppStack />
                  </ToastProvider>
                </ReferenceDataProvider>
              </SettingsProvider>
            </DataProvider>
          </SQLiteProvider>
        </Suspense>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
