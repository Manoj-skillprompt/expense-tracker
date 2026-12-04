import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { NAV_HEIGHT } from '@/components/BottomNav';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { CategoryIcon, OutlineButton, PrimaryButton, ProgressBar, Pressy, ScreenHeader, SectionTitle, Sheet, StatusPill } from '@/components/ui';
import { categoryLabel, categoryVisual } from '@/constants/categories';
import { t } from '@/constants/labels';
import { useDataVersion } from '@/context/DataContext';
import { budgetRepo } from '@/db/repositories/budgetRepo';
import { useBudgets } from '@/hooks/useBudgets';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { ensureNotificationPermission } from '@/services/notifications';
import { formatNPR, paisaToInput, toPaisa } from '@/utils/currency';

const RING_R = 44;
const RING_C = 2 * Math.PI * RING_R;

/** null = overall budget; undefined = sheet closed. */
type Editing = { categoryId: string | null; isNew: boolean } | undefined;

export default function BudgetsScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { summary, cycle } = useBudgets();
  const { categoryById } = useReferenceData();
  const [editing, setEditing] = useState<Editing>(undefined);

  const limit = summary?.totalLimit ?? 0;
  const spent = summary?.totalSpent ?? 0;
  const ratio = limit > 0 ? spent / limit : 0;
  const pct = Math.round(ratio * 100);
  const count = (summary?.rows.length ?? 0) + (summary?.hasOverall ? 1 : 0);
  const empty = summary !== undefined && count === 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, gap: 14, paddingBottom: NAV_HEIGHT + insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title={t('budgets_title')}
          right={
            <Pressy onPress={() => setEditing({ categoryId: '', isNew: true })} accessibilityLabel={t('budget_new')} style={[styles.newBtn, { backgroundColor: colors.primary }]}>
              <Icon name="plus" size={18} strokeWidth={2.6} color={colors.onPrimary} />
              <Txt size={14} weight={800} color={colors.onPrimary}>
                {t('budget_new')}
              </Txt>
            </Pressy>
          }
        />

        {/* Summary card */}
        <Pressy
          onPress={() => setEditing({ categoryId: null, isNew: !summary?.hasOverall })}
          pressedScale={0.99}
          accessibilityLabel={`${cycle.label} budget: ${pct}% used`}
          style={[styles.summary, { backgroundColor: colors.inkCard }]}>
          <View style={[styles.summaryDeco, { backgroundColor: colors.inkCardDeco }]} />
          <View style={{ width: 108, height: 108 }}>
            <Svg width={108} height={108} viewBox="0 0 108 108" style={{ transform: [{ rotate: '-90deg' }] }}>
              <Circle cx={54} cy={54} r={RING_R} fill="none" stroke={colors.inkCardTrack} strokeWidth={12} />
              {ratio > 0 ? (
                <Circle
                  cx={54}
                  cy={54}
                  r={RING_R}
                  fill="none"
                  stroke={ratio > 1 ? colors.danger : colors.sunDeep}
                  strokeWidth={12}
                  strokeLinecap="round"
                  strokeDasharray={`${Math.min(1, ratio) * RING_C} ${RING_C}`}
                />
              ) : null}
            </Svg>
            <View style={[StyleSheet.absoluteFill, styles.center]}>
              <Txt display size={24} weight={800} color={colors.onPrimary}>
                {pct}%
              </Txt>
              <Txt size={11} color={colors.inkCardMuted}>
                {t('budget_used')}
              </Txt>
            </View>
          </View>
          <View style={{ flex: 1, gap: 6 }}>
            <Txt size={13} weight={600} color={colors.inkCardMuted} numberOfLines={1}>
              {cycle.label} budget
            </Txt>
            <Txt display size={26} weight={800} lineHeight={28} color={spent > limit ? colors.pinkSoft : colors.onPrimary} numberOfLines={1} adjustsFontSizeToFit>
              {spent > limit ? `${formatNPR(spent - limit)} ` : `${formatNPR(limit - spent)} `}
              <Txt size={14} weight={600} color={colors.inkCardMuted}>
                {spent > limit ? 'over' : t('budget_left')}
              </Txt>
            </Txt>
            <Txt size={13} color={colors.inkCardMuted} numberOfLines={1} adjustsFontSizeToFit>
              {formatNPR(spent)} of {formatNPR(limit)}
            </Txt>
            <View style={[styles.daysPill, { backgroundColor: colors.sun }]}>
              <Txt size={12} weight={800} color={colors.inkCard}>
                {cycle.daysLeft} {cycle.daysLeft === 1 ? t('budget_day_to_go') : t('budget_days_to_go')}
              </Txt>
            </View>
          </View>
        </Pressy>

        <View style={styles.sectionRow}>
          <SectionTitle title={t('by_category')} />
          {count > 0 ? (
            <Txt size={13} weight={600} color={colors.muted}>
              {count} {count === 1 ? t('budgets_count_one') : t('budgets_count_many')}
            </Txt>
          ) : null}
        </View>

        {empty ? (
          <View style={[styles.empty, { backgroundColor: colors.surface }]}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft }]}>
              <Icon name="target" size={24} color={colors.primarySoftText} />
            </View>
            <Txt size={16} weight={800}>
              {t('budget_empty_title')}
            </Txt>
            <Txt size={13} color={colors.muted} align="center">
              {t('budget_empty_body')}
            </Txt>
            <PrimaryButton label={t('budget_new')} icon="plus" onPress={() => setEditing({ categoryId: '', isNew: true })} style={{ alignSelf: 'stretch', marginTop: 6 }} />
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            {summary?.rows.map((r) => {
              const cat = categoryById.get(r.budget.categoryId ?? '');
              return (
                <Pressy
                  key={r.budget.id}
                  onPress={() => setEditing({ categoryId: r.budget.categoryId, isNew: false })}
                  pressedScale={0.985}
                  accessibilityLabel={`${categoryLabel(cat)}: ${formatNPR(r.spent)} of ${formatNPR(r.limit)}`}
                  style={[styles.row, { backgroundColor: colors.surface }]}>
                  <CategoryIcon category={cat} size={42} iconSize={20} />
                  <View style={{ flex: 1, gap: 7, minWidth: 0 }}>
                    <View style={styles.rowTop}>
                      <Txt size={14} weight={800} numberOfLines={1} style={{ flexShrink: 1 }}>
                        {categoryLabel(cat)}
                      </Txt>
                      <StatusPill spent={r.spent} limit={r.limit} />
                    </View>
                    <ProgressBar ratio={r.ratio} color={categoryVisual(cat).chart} />
                    <Txt size={12} weight={600} color={colors.muted}>
                      {formatNPR(r.spent)} of {formatNPR(r.limit)}
                    </Txt>
                  </View>
                </Pressy>
              );
            })}
          </View>
        )}
      </ScrollView>

      <BudgetSheet editing={editing} onClose={() => setEditing(undefined)} />
    </View>
  );
}

function BudgetSheet({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const db = useSQLiteContext();
  const toast = useToast();
  const { notifyChanged } = useDataVersion();
  const { colors } = useTheme();
  const { categories, categoryById } = useReferenceData();
  const { summary } = useBudgets();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [openedFor, setOpenedFor] = useState<Editing>(undefined);

  // Reset the form each time the sheet opens.
  if (editing !== openedFor) {
    setOpenedFor(editing);
    if (editing) {
      const existing =
        editing.categoryId === null
          ? summary?.hasOverall
            ? summary.totalLimit
            : undefined
          : summary?.rows.find((r) => r.budget.categoryId === editing.categoryId)?.limit;
      setCategoryId(editing.categoryId === '' ? null : editing.categoryId);
      setAmount(existing ? paisaToInput(existing) : '');
    }
  }

  const choosing = editing?.isNew && editing.categoryId === '';
  const expenseCats = categories.filter((c) => c.type === 'expense');
  const budgeted = new Set(summary?.rows.map((r) => r.budget.categoryId));
  const exists = categoryId === null ? !!summary?.hasOverall : budgeted.has(categoryId);
  const name = categoryId === null ? t('budget_overall') : categoryLabel(categoryById.get(categoryId));

  const save = async () => {
    const p = toPaisa(amount);
    if (p === null || p <= 0) {
      toast(t('need_amount'), { tone: 'error' });
      return;
    }
    try {
      await budgetRepo.upsert(db, categoryId, p);
    } catch {
      toast('Could not save. Please try again.', { tone: 'error' });
      return;
    }
    notifyChanged();
    onClose();
    toast(t('budget_saved'));
    // Budget alerts are notifications: ask now (once), or BudgetWatcher's alerts are silently dropped.
    if (editing?.isNew) void ensureNotificationPermission(true).catch(() => undefined);
  };
  const remove = async () => {
    await budgetRepo.remove(db, categoryId);
    notifyChanged();
    onClose();
    toast(t('budget_removed'));
  };

  return (
    <Sheet visible={!!editing} onClose={onClose} title={editing?.isNew ? t('budget_new') : name}>
      {choosing ? (
        <View style={styles.catGrid}>
          {[null, ...expenseCats.map((c) => c.id)].map((id) => {
            const cat = id ? categoryById.get(id) : undefined;
            const on = id === categoryId;
            return (
              <Pressy key={id ?? 'overall'} onPress={() => setCategoryId(id)} accessibilityState={{ selected: on }} style={styles.catCell}>
                <View style={{ borderRadius: 18, boxShadow: on ? `0 0 0 3px ${colors.bg}, 0 0 0 5px ${colors.primary}` : undefined }}>
                  {id ? (
                    <CategoryIcon category={cat} size={54} iconSize={24} radius={18} />
                  ) : (
                    <View style={[styles.overallTile, { backgroundColor: colors.inkCard }]}>
                      <Icon name="target" size={24} color={colors.sun} />
                    </View>
                  )}
                </View>
                <Txt size={12} weight={700} numberOfLines={1}>
                  {id ? categoryLabel(cat) : t('budget_overall')}
                </Txt>
              </Pressy>
            );
          })}
        </View>
      ) : null}
      <View style={[styles.inputWrap, { backgroundColor: colors.surface }]}>
        <Txt size={12} weight={600} color={colors.muted}>
          {t('budget_limit')}
          {choosing ? ` · ${name}` : ''}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt display size={22} weight={800} color={colors.muted}>
            Rs
          </Txt>
          <TextInput
            value={amount}
            onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 12))}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            autoFocus={!choosing}
            accessibilityLabel={t('budget_limit')}
            style={[styles.input, { color: colors.ink, fontFamily: 'BricolageGrotesque_800ExtraBold' }]}
          />
        </View>
      </View>
      <PrimaryButton label={t('budget_save')} icon="check" onPress={() => void save()} />
      {exists && !choosing ? <OutlineButton label={t('budget_remove')} icon="trash" color={colors.danger} onPress={() => void remove()} /> : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  newBtn: { height: 42, paddingHorizontal: 14, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  summary: { borderRadius: 28, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 18, overflow: 'hidden' },
  summaryDeco: { position: 'absolute', width: 120, height: 120, borderRadius: 60, right: -30, bottom: -50 },
  center: { alignItems: 'center', justifyContent: 'center' },
  daysPill: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  row: { borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  empty: { borderRadius: 24, padding: 20, alignItems: 'center', gap: 8 },
  emptyIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  catCell: { width: '25%', alignItems: 'center', gap: 6 },
  overallTile: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  inputWrap: { borderRadius: 20, padding: 14, gap: 4 },
  input: { flex: 1, fontSize: 32, paddingVertical: 0 },
});
