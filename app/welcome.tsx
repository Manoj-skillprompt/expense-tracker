import { StatusBar } from 'expo-status-bar';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import { PrimaryButton, Pressy } from '@/components/ui';
import { t } from '@/constants/labels';
import { useSettings } from '@/context/SettingsContext';
import { useTheme } from '@/hooks/useTheme';
import { categoryColors } from '@/theme/tokens';

const FRAME_W = 390;
const FRAME_H = 470;

export default function WelcomeScreen() {
  const { colors, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { setOnboarded } = useSettings();

  // The illustration is drawn on the design's 390-wide frame and scaled to fit.
  const scale = Math.min(1, width / FRAME_W, (height * 0.56) / FRAME_H);
  const start = () => setOnboarded(true);

  return (
    <View style={{ flex: 1, backgroundColor: colors.primary }}>
      <StatusBar style="light" />
      <View style={{ height: FRAME_H * scale + Math.max(0, insets.top - 20), alignItems: 'center', justifyContent: 'flex-end' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ width: FRAME_W, height: FRAME_H, transform: [{ scale }], transformOrigin: 'bottom' }}>
          <View style={[styles.abs, { width: 300, height: 300, borderRadius: 150, backgroundColor: colors.welcomeCircle, left: 45, top: 90 }]} />
          <View style={[styles.abs, { width: 120, height: 120, borderRadius: 60, backgroundColor: colors.sunDeep, right: -30, top: 40 }]} />
          <View style={[styles.abs, { width: 70, height: 70, borderRadius: 22, backgroundColor: colors.pink, left: 24, top: 70, transform: [{ rotate: '-14deg' }] }]} />
          <View style={[styles.abs, { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.teal, left: 60, top: 380 }]} />

          <SampleCard
            style={{ left: 52, top: 150, transform: [{ rotate: '-6deg' }], boxShadow: shadow.floating }}
            icon="food"
            tint={categoryColors.food}
            title="Momo"
            sub={t('cat_food')}
            amount="−450"
            amountColor={colors.expense}
          />
          <SampleCard
            style={{ left: 140, top: 250, transform: [{ rotate: '5deg' }], boxShadow: shadow.floating }}
            icon="salary"
            tint={{ bg: colors.incomeChipBg, fg: colors.incomeChipFg }}
            title={t('cat_salary')}
            sub={t('income')}
            amount="+1,20,000"
            amountColor={colors.income}
          />

          <View style={[styles.abs, styles.micBadge, { backgroundColor: colors.inkCard, boxShadow: shadow.micHalo }]}>
            <Icon name="mic" size={34} color={colors.sun} />
          </View>

          <View style={[styles.abs, styles.wave]}>
            {(
              [
                [14, colors.sun],
                [26, colors.sun],
                [36, colors.onPrimary],
                [20, colors.pink],
                [30, colors.onPrimary],
                [12, colors.sun],
                [24, colors.pink],
                [16, colors.onPrimary],
              ] as const
            ).map(([h, c], i) => (
              <View key={i} style={{ width: 6, height: h, borderRadius: 3, backgroundColor: c }} />
            ))}
          </View>
        </View>
      </View>

      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 }]}>
        <View style={{ flexDirection: 'row', gap: 6 }} accessibilityElementsHidden>
          <View style={{ width: 26, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.dotSoft }} />
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.dotSoft }} />
        </View>
        <Txt display size={34} weight={800} lineHeight={37} letterSpacing={-0.8} accessibilityRole="header">
          {t('welcome_title_1')}
          <Txt display size={34} weight={800} color={colors.primaryText}>
            {t('welcome_title_2')}
          </Txt>
        </Txt>
        <Txt size={15} lineHeight={23} color={colors.muted}>
          {t('welcome_sub')}
        </Txt>
        <View style={{ flex: 1, minHeight: 8 }} />
        <PrimaryButton label={t('welcome_start')} onPress={start} />
        <Pressy onPress={start} style={{ alignSelf: 'center', padding: 6 }} accessibilityLabel={t('welcome_login_2')}>
          <Txt size={14} weight={600} color={colors.muted} align="center">
            {t('welcome_login_1')}
            <Txt size={14} weight={800} color={colors.primaryText}>
              {t('welcome_login_2')}
            </Txt>
          </Txt>
        </Pressy>
      </View>
    </View>
  );
}

function SampleCard({
  style,
  icon,
  tint,
  title,
  sub,
  amount,
  amountColor,
}: {
  style: object;
  icon: 'food' | 'salary';
  tint: { bg: string; fg: string };
  title: string;
  sub: string;
  amount: string;
  amountColor: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.abs, styles.card, { backgroundColor: colors.surface }, style]}>
      <View style={[styles.cardIcon, { backgroundColor: tint.bg }]}>
        <Icon name={icon} size={20} color={tint.fg} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt size={14} weight={700}>
          {title}
        </Txt>
        <Txt size={11} color={colors.muted}>
          {sub}
        </Txt>
      </View>
      <Txt size={14} weight={800} color={amountColor}>
        {amount}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  card: { width: 210, borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  micBadge: { left: 230, top: 120, width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center' },
  wave: { left: 120, top: 360, height: 36, flexDirection: 'row', alignItems: 'center', gap: 4 },
  sheet: { flex: 1, borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingTop: 30, paddingHorizontal: 26, gap: 14 },
});
