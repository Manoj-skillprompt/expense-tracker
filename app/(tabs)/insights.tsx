import { useMemo, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { NAV_HEIGHT } from '@/components/BottomNav';
import { Icon } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import { IconButton, Pressy, ScreenHeader } from '@/components/ui';
import { categoryLabel, categoryVisual } from '@/constants/categories';
import { natureLabel, t } from '@/constants/labels';
import { useSettings } from '@/context/SettingsContext';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import { SPENDING_NATURES } from '@/db/types';
import { useCycle, useToday } from '@/hooks/useCycle';
import { useQuery } from '@/hooks/useQuery';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { formatNPR } from '@/utils/currency';
import {
  donutSegments,
  naturePercents,
  percents,
  weekBars,
  weekRange,
  yearRange,
  type InsightPeriod,
} from '@/utils/insights';

const MAX_LEGEND = 6;

export default function InsightsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { calendarMode } = useSettings();
  const { activeLedger, categoryById } = useReferenceData();
  const ledgerId = activeLedger?.id ?? null;
  const cycle = useCycle();
  const today = useToday();
  const [period, setPeriod] = useState<InsightPeriod>('month');

  const range = useMemo(() => {
    const now = new Date();
    if (period === 'week') {
      const w = weekRange(now);
      return { fromIso: w.start.toISOString(), toIso: w.end.toISOString() };
    }
    if (period === 'year') {
      const y = yearRange(now, calendarMode);
      return { fromIso: y.start.toISOString(), toIso: y.end.toISOString() };
    }
    return { fromIso: cycle.startIso, toIso: cycle.endIso };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, calendarMode, cycle.startIso, cycle.endIso, today]);

  const week = useMemo(() => {
    const w = weekRange(new Date());
    return { fromIso: w.start.toISOString(), toIso: w.end.toISOString() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  const { data } = useQuery(
    async (db) => {
      const [byCat, nature, weekRows] = await Promise.all([
        transactionRepo.spendByCategory(db, range.fromIso, range.toIso, ledgerId),
        transactionRepo.natureTotals(db, range.fromIso, range.toIso, ledgerId),
        transactionRepo.expenseDays(db, week.fromIso, week.toIso, ledgerId),
      ]);
      return { byCat, nature, weekRows };
    },
    [range.fromIso, range.toIso, week.fromIso, ledgerId],
  );

  // Donut: top 5 categories + "Other" for the rest.
  const slices = useMemo(() => {
    const rows = data?.byCat ?? [];
    const top = rows.slice(0, MAX_LEGEND - (rows.length > MAX_LEGEND ? 1 : 0));
    const rest = rows.slice(top.length).reduce((s, r) => s + r.totalPaisa, 0);
    const list = top.map((r) => {
      const cat = r.categoryId ? categoryById.get(r.categoryId) : undefined;
      return { key: r.categoryId ?? 'none', label: categoryLabel(cat), value: r.totalPaisa, color: categoryVisual(cat).chart };
    });
    if (rest > 0) list.push({ key: 'rest', label: 'Other', value: rest, color: categoryVisual(null).chart });
    const pct = percents(list.map((l) => l.value));
    return list.map((l, i) => ({ ...l, pct: pct[i] }));
  }, [data?.byCat, categoryById]);

  const total = slices.reduce((s, l) => s + l.value, 0);
  const segments = donutSegments(slices.map((s) => ({ key: s.key, value: s.value })));
  const wk = useMemo(() => weekBars(data?.weekRows ?? [], new Date()), [data?.weekRows]);
  const natPct = data ? naturePercents(data.nature) : { must: 0, need: 0, want: 0 };
  const natTotal = data ? SPENDING_NATURES.reduce((s, n) => s + data.nature[n], 0) : 0;

  const topName = slices[0]?.key !== 'rest' ? slices[0]?.label : undefined;
  const maxDay = wk.bars.find((b) => b.isMax);
  const periodWord = period === 'week' ? 'this week' : period === 'month' ? 'this month' : 'this year';

  const share = () => {
    const lines = [
      `Spending ${periodWord}: ${formatNPR(total)}`,
      ...slices.map((s) => `• ${s.label}: ${formatNPR(s.value)} (${s.pct}%)`),
      natTotal > 0 ? `Must ${natPct.must}% · Need ${natPct.need}% · Want ${natPct.want}%` : '',
    ].filter(Boolean);
    void Share.share({ message: lines.join('\n') });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, gap: 14, paddingBottom: NAV_HEIGHT + insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}>
        <ScreenHeader title={t('insights_title')} right={<IconButton icon="share" label={t('share_report')} onPress={share} iconSize={20} strokeWidth={2} />} />

        {/* Week / Month / Year */}
        <View accessibilityRole="radiogroup" style={[styles.periods, { backgroundColor: colors.surface }]}>
          {(['week', 'month', 'year'] as InsightPeriod[]).map((p) => {
            const on = p === period;
            return (
              <Pressy
                key={p}
                onPress={() => setPeriod(p)}
                accessibilityState={{ selected: on }}
                pressedScale={0.98}
                style={[styles.periodBtn, { backgroundColor: on ? colors.primary : 'transparent' }]}>
                <Txt size={14} weight={800} color={on ? colors.onPrimary : colors.muted}>
                  {t(`period_${p}`)}
                </Txt>
              </Pressy>
            );
          })}
        </View>

        {/* Donut */}
        <View style={[styles.card, styles.donutCard, { backgroundColor: colors.surface }]}>
          <View
            style={{ width: 156, height: 156 }}
            accessible
            accessibilityRole="image"
            accessibilityLabel={total > 0 ? `Spending by category: ${slices.map((s) => `${s.label} ${s.pct}%`).join(', ')}` : t('insights_empty')}>
            <Svg width={156} height={156} viewBox="0 0 180 180" style={{ transform: [{ rotate: '-90deg' }] }}>
              {segments.length === 0 ? (
                <Circle cx={90} cy={90} r={70} fill="none" stroke={colors.divider} strokeWidth={22} />
              ) : (
                segments.map((s, i) => (
                  <Circle
                    key={s.key}
                    cx={90}
                    cy={90}
                    r={70}
                    fill="none"
                    stroke={slices[i].color}
                    strokeWidth={22}
                    strokeLinecap="round"
                    strokeDasharray={`${s.dash} ${s.gap}`}
                    strokeDashoffset={s.offset}
                  />
                ))
              )}
            </Svg>
            <View style={[StyleSheet.absoluteFill, styles.donutCenter]} pointerEvents="none">
              <Txt size={11} weight={600} color={colors.muted}>
                {t('spent')}
              </Txt>
              <Txt display size={20} weight={800} numberOfLines={1} adjustsFontSizeToFit style={{ maxWidth: 104 }}>
                {formatNPR(total)}
              </Txt>
            </View>
          </View>
          <View style={{ flex: 1, gap: 7 }}>
            {slices.length === 0 ? (
              <Txt size={13} color={colors.muted}>
                {t('insights_empty')}
              </Txt>
            ) : (
              slices.map((s) => (
                <View key={s.key} style={styles.legendRow}>
                  <View style={{ width: 10, height: 10, borderRadius: 4, backgroundColor: s.color }} />
                  <Txt size={13} weight={600} style={{ flex: 1 }} numberOfLines={1}>
                    {s.label}
                  </Txt>
                  <Txt size={13} weight={800}>
                    {s.pct}%
                  </Txt>
                </View>
              ))
            )}
          </View>
        </View>

        {/* This week */}
        <View style={[styles.card, { backgroundColor: colors.surface, gap: 14 }]}>
          <View style={styles.weekHead}>
            <Txt size={16} weight={800} accessibilityRole="header">
              {t('this_week')}
            </Txt>
            <Txt size={13} weight={600} color={colors.muted}>
              {formatNPR(wk.totalPaisa)}
            </Txt>
          </View>
          <View style={styles.bars}>
            {wk.bars.map((b, i) => {
              const future = b.state === 'future';
              const color = b.isMax ? colors.primary : b.state === 'today' ? colors.sunDeep : colors.barSoft;
              const h = future ? 6 : Math.max(6, b.ratio * 78);
              return (
                <View key={i} style={styles.barCol} accessible accessibilityLabel={`${b.dayName}: ${formatNPR(b.totalPaisa)}`}>
                  {b.isMax ? (
                    <View style={[styles.tag, { backgroundColor: colors.badgeBg }]}>
                      <Txt size={10} weight={800} color={colors.badgeFg} numberOfLines={1}>
                        {formatNPR(b.totalPaisa, { prefix: false })}
                      </Txt>
                    </View>
                  ) : null}
                  <View
                    style={[
                      styles.bar,
                      { height: `${h}%` },
                      future ? { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.barSoft } : { backgroundColor: color },
                    ]}
                  />
                  <Txt size={11} weight={b.isMax ? 800 : 700} color={b.isMax ? colors.ink : colors.muted}>
                    {b.label}
                  </Txt>
                </View>
              );
            })}
          </View>
        </View>

        {/* Insight sentence */}
        <View style={[styles.insight, { backgroundColor: colors.sun }]}>
          <View style={[styles.insightIcon, { backgroundColor: colors.inkCard }]}>
            <Icon name="bulb" size={20} color={colors.sun} />
          </View>
          <Txt size={14} lineHeight={20} color={colors.insightText} style={{ flex: 1 }}>
            {topName ? (
              <>
                <Txt size={14} weight={800} color={colors.insightText}>
                  {topName} is your top spend {periodWord}.
                </Txt>
                {maxDay ? ` ${maxDay.dayName} was your biggest day this week.` : ' Nothing spent yet this week.'}
              </>
            ) : (
              t('insights_empty')
            )}
          </Txt>
        </View>

        {/* Must / Need / Want */}
        <View style={[styles.card, { backgroundColor: colors.surface, gap: 12 }]}>
          <View style={{ gap: 2 }}>
            <Txt size={16} weight={800} accessibilityRole="header">
              {t('nature_title')}
            </Txt>
            <Txt size={13} color={colors.muted}>
              {t('nature_sub')}
            </Txt>
          </View>
          <View style={[styles.stack, { backgroundColor: colors.divider }]}>
            {natTotal > 0
              ? SPENDING_NATURES.map((n) =>
                  data && data.nature[n] > 0 ? <View key={n} style={{ flex: data.nature[n], backgroundColor: colors[n] }} /> : null,
                )
              : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {SPENDING_NATURES.map((n) => (
              <View key={n} style={[styles.natTile, { backgroundColor: colors.bg }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 4, backgroundColor: colors[n] }} />
                  <Txt size={12} weight={700} color={colors.muted}>
                    {natureLabel(n)}
                  </Txt>
                </View>
                <Txt display size={20} weight={800}>
                  {natPct[n]}%
                </Txt>
                <Txt size={11} weight={600} color={colors.muted} numberOfLines={1} adjustsFontSizeToFit>
                  {formatNPR(data?.nature[n] ?? 0)}
                </Txt>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  periods: { flexDirection: 'row', borderRadius: 16, padding: 4, gap: 4 },
  periodBtn: { flex: 1, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 26, padding: 18 },
  donutCard: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  donutCenter: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  weekHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  bars: { flexDirection: 'row', gap: 10, height: 120, alignItems: 'flex-end' },
  barCol: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 6 },
  bar: { width: '100%', borderRadius: 10 },
  tag: { position: 'absolute', top: -4, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8, zIndex: 1, minWidth: 40, alignItems: 'center' },
  insight: { borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  insightIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stack: { height: 12, borderRadius: 999, overflow: 'hidden', flexDirection: 'row', gap: 2 },
  natTile: { flex: 1, borderRadius: 16, padding: 10, gap: 2 },
});
