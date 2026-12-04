import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, ScrollView, StyleSheet, TextInput, View, type ListRenderItem } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NAV_HEIGHT } from '@/components/BottomNav';
import { Icon } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import { Chip, PillButton, ScreenHeader, Sheet, SheetOption, TransactionRow } from '@/components/ui';
import { natureLabel, t } from '@/constants/labels';
import { useDataVersion } from '@/context/DataContext';
import { useSettings } from '@/context/SettingsContext';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import { SPENDING_NATURES, type SpendingNature, type Transaction, type TransactionFilter } from '@/db/types';
import { useCycle } from '@/hooks/useCycle';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { dayKey } from '@/utils/bsDate';
import { formatNPR } from '@/utils/currency';
import { dayLabel, formatTime } from '@/utils/dates';
import { cycleRange, formatCycleRange } from '@/utils/payCycle';

const PAGE = 40;
type Filter = 'all' | 'expense' | 'income' | 'voice';
type Item = { kind: 'head'; key: string; label: string } | { kind: 'row'; key: string; tx: Transaction };

interface Period {
  key: string;
  label: string;
  fromIso?: string;
  toIso?: string;
}

export default function ActivityScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { version } = useDataVersion();
  const { calendarMode, cycleStartDay } = useSettings();
  const { ledgers, activeLedger, categoryById, ledgerById } = useReferenceData();
  const cycle = useCycle();

  // Last 12 cycles + all time.
  const periods = useMemo<Period[]>(() => {
    const out: Period[] = [];
    let r = cycleRange(new Date(cycle.start), calendarMode, cycleStartDay);
    for (let i = 0; i < 12; i++) {
      out.push({ key: r.startIso, label: formatCycleRange(r, calendarMode), fromIso: r.startIso, toIso: r.endIso });
      r = cycleRange(new Date(r.start.getTime() - 86_400_000), calendarMode, cycleStartDay);
    }
    out.push({ key: 'all', label: 'All time' });
    return out;
  }, [cycle.start, calendarMode, cycleStartDay]);

  const [periodKey, setPeriodKey] = useState<string>(cycle.startIso);
  const period = periods.find((p) => p.key === periodKey) ?? periods[0];
  const [filter, setFilter] = useState<Filter>('all');
  const [nature, setNature] = useState<SpendingNature | null>(null);
  const [ledgerId, setLedgerId] = useState<string | null | undefined>(undefined); // undefined = active ledger
  const effectiveLedger = ledgerId === undefined ? activeLedger?.id ?? null : ledgerId;
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [sheet, setSheet] = useState<'period' | 'ledger' | null>(null);

  // Debounce typing so each keystroke doesn't hit SQLite.
  useEffect(() => {
    const h = setTimeout(() => setSearch(query.trim()), 220);
    return () => clearTimeout(h);
  }, [query]);

  const baseFilter = useMemo<TransactionFilter>(
    () => ({
      fromIso: period.fromIso,
      toIso: period.toIso,
      ledgerId: effectiveLedger,
      type: filter === 'expense' || filter === 'income' ? filter : nature ? 'expense' : null,
      source: filter === 'voice' ? 'voice' : null,
      spendingNature: nature,
      search: search || undefined,
    }),
    [period.fromIso, period.toIso, effectiveLedger, filter, nature, search],
  );

  const [rows, setRows] = useState<Transaction[]>([]);
  const [totals, setTotals] = useState({ expensePaisa: 0, incomePaisa: 0, count: 0 });
  const [done, setDone] = useState(false);
  const loadingMore = useRef(false);
  const reqId = useRef(0);

  useEffect(() => {
    const id = ++reqId.current;
    Promise.all([transactionRepo.list(db, { ...baseFilter, limit: PAGE }), transactionRepo.summary(db, baseFilter)]).then(([list, sum]) => {
      if (id !== reqId.current) return;
      setRows(list);
      setDone(list.length < PAGE);
      setTotals(sum);
    });
  }, [db, baseFilter, version]);

  const loadMore = useCallback(() => {
    if (done || loadingMore.current || rows.length === 0) return;
    loadingMore.current = true;
    const id = reqId.current;
    const last = rows[rows.length - 1];
    transactionRepo
      .list(db, { ...baseFilter, limit: PAGE, after: { dateIso: last.dateIso, createdAt: last.createdAt, id: last.id } })
      .then((more) => {
        if (id !== reqId.current) return;
        setRows((r) => [...r, ...more]);
        setDone(more.length < PAGE);
      })
      .finally(() => {
        loadingMore.current = false;
      });
  }, [db, baseFilter, done, rows]);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    let last = '';
    const now = new Date();
    for (const tx of rows) {
      const k = dayKey(tx.dateIso);
      if (k !== last) {
        out.push({ kind: 'head', key: `h${k}`, label: dayLabel(tx.dateIso, calendarMode, now) });
        last = k;
      }
      out.push({ kind: 'row', key: tx.id, tx });
    }
    return out;
  }, [rows, calendarMode]);

  const openTx = useCallback((tx: Transaction) => router.push({ pathname: '/confirm', params: { id: tx.id } }), []);

  const renderItem = useCallback<ListRenderItem<Item>>(
    ({ item }) =>
      item.kind === 'head' ? (
        <Txt size={12} weight={800} letterSpacing={0.6} upper color={colors.muted} style={{ marginTop: 6 }}>
          {item.label}
        </Txt>
      ) : (
        <TransactionRow
          tx={item.tx}
          category={item.tx.categoryId ? categoryById.get(item.tx.categoryId) : undefined}
          meta={formatTime(item.tx.dateIso)}
          onPress={openTx}
        />
      ),
    [colors.muted, categoryById, openTx],
  );

  const ledgerLabel = effectiveLedger ? ledgerById.get(effectiveLedger)?.name ?? t('pick_ledger') : t('ledger_all');

  const header = (
    <View style={{ gap: 14, paddingBottom: 6 }}>
      <View style={[styles.search, { backgroundColor: colors.surface }]}>
        <Icon name="search" size={20} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('search_placeholder')}
          placeholderTextColor={colors.muted}
          accessibilityLabel={t('search_label')}
          returnKeyType="search"
          clearButtonMode="while-editing"
          style={[styles.input, { color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium' }]}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
        {(['all', 'expense', 'income', 'voice'] as Filter[]).map((f) => (
          <Chip
            key={f}
            label={t(`filter_${f}`)}
            selected={filter === f && !(f === 'all' && nature)}
            onPress={() => {
              setFilter(f);
              // Must/Need/Want only applies to expenses.
              if (f !== 'expense') setNature(null);
            }}
          />
        ))}
        {ledgers.length > 1 ? <Chip label={ledgerLabel} icon="book" selected={ledgerId !== undefined} onPress={() => setSheet('ledger')} /> : null}
        {SPENDING_NATURES.map((n) => (
          <Chip
            key={n}
            label={natureLabel(n)}
            dot={colors[n]}
            selected={nature === n}
            onPress={() => {
              setNature((cur) => (cur === n ? null : n));
              if (filter === 'income' || filter === 'voice') setFilter('all');
            }}
          />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={[styles.tile, { backgroundColor: colors.surface }]}>
          <Txt size={12} weight={600} color={colors.muted}>
            {t('spent')}
          </Txt>
          <Txt size={17} weight={800} color={colors.expense} numberOfLines={1} adjustsFontSizeToFit>
            {formatNPR(totals.expensePaisa)}
          </Txt>
        </View>
        <View style={[styles.tile, { backgroundColor: colors.surface }]}>
          <Txt size={12} weight={600} color={colors.muted}>
            {t('earned')}
          </Txt>
          <Txt size={17} weight={800} color={colors.income} numberOfLines={1} adjustsFontSizeToFit>
            {formatNPR(totals.incomePaisa)}
          </Txt>
        </View>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12 }}>
      <View style={{ paddingHorizontal: 20, paddingBottom: 14 }}>
        <ScreenHeader title={t('activity_title')} right={<PillButton label={period.label} onPress={() => setSheet('period')} accessibilityLabel={`${t('pick_month')}: ${period.label}`} />} />
      </View>
      <FlatList
        data={items}
        keyExtractor={(i) => i.key}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={[styles.empty, { backgroundColor: colors.surface }]}>
            <Txt size={14} color={colors.muted} align="center">
              {search ? `No matches for “${search}”.` : t('activity_empty')}
            </Txt>
          </View>
        }
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8, paddingBottom: NAV_HEIGHT + insets.bottom + 40 }}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={14}
        windowSize={9}
        removeClippedSubviews={Platform.OS === 'android'}
        showsVerticalScrollIndicator={false}
      />

      <Sheet visible={sheet === 'period'} onClose={() => setSheet(null)} title={t('pick_month')}>
        {periods.map((p) => (
          <SheetOption key={p.key} label={p.label} selected={p.key === period.key} onPress={() => { setPeriodKey(p.key); setSheet(null); }} />
        ))}
      </Sheet>
      <Sheet visible={sheet === 'ledger'} onClose={() => setSheet(null)} title={t('pick_ledger')}>
        <SheetOption label={t('ledger_all')} selected={effectiveLedger === null} onPress={() => { setLedgerId(null); setSheet(null); }} />
        {ledgers.map((l) => (
          <SheetOption key={l.id} label={l.name} selected={effectiveLedger === l.id} onPress={() => { setLedgerId(l.id === activeLedger?.id ? undefined : l.id); setSheet(null); }} />
        ))}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  search: { height: 48, borderRadius: 16, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, fontSize: 14, paddingVertical: 0, height: '100%' },
  tile: { flex: 1, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, gap: 2 },
  empty: { borderRadius: 20, padding: 20, marginTop: 6 },
});
