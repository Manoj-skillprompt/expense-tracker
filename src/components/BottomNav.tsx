import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { t, type LabelKey } from '@/constants/labels';
import { useTheme } from '@/hooks/useTheme';

import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';
import { Pressy } from './ui';

/** Height of the white bar above the home-indicator inset. */
export const NAV_HEIGHT = 84;

const ITEMS: Record<string, { icon: IconName; label: LabelKey }> = {
  index: { icon: 'navHome', label: 'tab_home' },
  activity: { icon: 'navActivity', label: 'tab_activity' },
  insights: { icon: 'navInsights', label: 'tab_insights' },
  budgets: { icon: 'navBudgets', label: 'tab_budgets' },
};

/** White bar, radius 28 on top: Home · Activity · [mic FAB] · Insights · Budgets. */
export function BottomNav({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, shadow } = useTheme();

  const item = (index: number) => {
    const route = state.routes[index];
    if (!route) return null;
    const meta = ITEMS[route.name];
    if (!meta) return null;
    const focused = state.index === index;
    const color = focused ? colors.primaryText : colors.muted;
    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigateToTab(route.key);
    };
    return (
      <Pressy
        key={route.key}
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={t(meta.label)}
        style={styles.item}>
        <Icon name={meta.icon} size={24} color={color} />
        <Txt size={11} weight={focused ? 800 : 600} color={color}>
          {t(meta.label)}
        </Txt>
      </Pressy>
    );
  };

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        { height: NAV_HEIGHT + insets.bottom, paddingBottom: insets.bottom, backgroundColor: colors.surface, boxShadow: shadow.nav },
      ]}>
      {item(0)}
      {item(1)}
      <Pressy
        onPress={() => router.push('/voice')}
        accessibilityLabel={t('a11y_voice_fab')}
        pressedScale={0.94}
        style={[
          styles.fab,
          { backgroundColor: colors.primary, boxShadow: shadow.fab(colors.sun) },
        ]}>
        <Icon name="mic" size={28} strokeWidth={2.2} color={colors.onPrimary} />
      </Pressy>
      {item(2)}
      {item(3)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  item: { width: 60, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
  fab: { width: 68, height: 68, borderRadius: 34, marginTop: -46, alignItems: 'center', justifyContent: 'center' },
});
