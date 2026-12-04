import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountSheet, ACCOUNT_ICONS, CategoryGrid, CategorySheet, DateSheet, NatureSheet, NoteSheet, type PickerKind } from '@/components/EntryPickers';
import { Icon, type IconName } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { IconButton, PrimaryButton, Pressy, SegmentedToggle } from '@/components/ui';
import { categoryLabel, GRID_KEYS } from '@/constants/categories';
import { labelFor, natureLabel, t } from '@/constants/labels';
import { useDataVersion } from '@/context/DataContext';
import { useSettings } from '@/context/SettingsContext';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import type { SpendingNature, TxType } from '@/db/types';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { saveDraft } from '@/services/entries';
import { groupRupeeInput, toPaisa } from '@/utils/currency';
import { KEYS, pressKey } from '@/utils/keypad';
import { dayLabel } from '@/utils/dates';
import { goBack } from '@/utils/nav';

export default function AddScreen() {
  const db = useSQLiteContext();
  const toast = useToast();
  const { notifyChanged } = useDataVersion();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ type?: string }>();
  const { calendarMode, setActiveLedgerId } = useSettings();
  const { categories, accounts, ledgers, activeLedger, categoryById, accountById } = useReferenceData();

  const [type, setType] = useState<TxType>(params.type === 'income' ? 'income' : 'expense');
  const [amount, setAmount] = useState('0');
  const gridIds = useMemo(
    () => GRID_KEYS[type].map((k) => categories.find((c) => c.key === k)?.id).filter((x): x is string => !!x),
    [categories, type],
  );
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [dateIso, setDateIso] = useState(() => new Date().toISOString());
  const [note, setNote] = useState('');
  const [nature, setNature] = useState<SpendingNature | null>(null);
  const [picker, setPicker] = useState<PickerKind>(null);
  const [saving, setSaving] = useState(false);
  // State updates aren't synchronous: the ref stops a double tap in the same frame.
  const savingRef = useRef(false);

  const catId = categoryId ?? gridIds[0] ?? null;
  const category = catId ? categoryById.get(catId) : undefined;
  const accId = accountId ?? accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id ?? null;
  const account = accId ? accountById.get(accId) : undefined;
  const effectiveNature: SpendingNature = nature ?? category?.defaultNature ?? 'need';

  // A category picked from "More" takes the last grid slot so it stays visible.
  const shownIds: (string | 'more')[] = catId && !gridIds.slice(0, 7).includes(catId) ? [...gridIds.slice(0, 6), catId, 'more'] : [...gridIds.slice(0, 7), 'more'];

  const switchType = (next: TxType) => {
    if (next === type) return;
    setType(next);
    setCategoryId(null); // reset to the first item
    setNature(null);
  };
  const pickCategory = (id: string) => {
    setCategoryId(id);
    setNature(null); // follow the category's default Must/Need/Want
  };
  const cycleLedger = () => {
    if (ledgers.length < 2 || !activeLedger) return;
    const i = ledgers.findIndex((l) => l.id === activeLedger.id);
    setActiveLedgerId(ledgers[(i + 1) % ledgers.length].id);
  };

  const [intPart, fracPart] = amount.split('.');
  const display = groupRupeeInput(intPart) + (fracPart !== undefined ? `.${fracPart}` : '');
  const amountPaisa = toPaisa(amount);
  const amountColor = type === 'expense' ? colors.expense : colors.income;

  const save = async () => {
    if (!amountPaisa || amountPaisa <= 0) {
      toast(t('need_amount'), { tone: 'error' });
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const { tx } = await saveDraft(db, {
        type,
        amountPaisa,
        categoryId: catId,
        accountId: accId,
        note,
        dateIso,
        ledgerId: activeLedger?.id ?? null,
        nature: effectiveNature,
        source: 'manual',
        transcript: null,
      });
      notifyChanged();
      goBack();
      toast(t('saved'), {
        action: {
          label: t('undo'),
          onPress: () => {
            void transactionRepo.remove(db, tx.id).then(notifyChanged);
          },
        },
      });
    } catch {
      savingRef.current = false;
      setSaving(false);
      toast('Could not save. Please try again.', { tone: 'error' });
    }
  };

  const chips: { key: string; icon: IconName; label: string; flex: number; onPress: () => void; dot?: string }[] = [
    { key: 'date', icon: 'calendar', label: dayLabel(dateIso, calendarMode), flex: 1, onPress: () => setPicker('date') },
    { key: 'acc', icon: ACCOUNT_ICONS[account?.key ?? ''] ?? 'cash', label: account ? labelFor(account.key, account.name) : t('acc_cash'), flex: 1, onPress: () => setPicker('account') },
    ...(type === 'expense'
      ? [{ key: 'nature', icon: 'layers' as IconName, label: natureLabel(effectiveNature), flex: 0.9, dot: colors[effectiveNature], onPress: () => setPicker('nature') }]
      : []),
    { key: 'note', icon: 'pencilSmall', label: note || t('add_note'), flex: 1.3, onPress: () => setPicker('note') },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.header}>
        <IconButton icon="close" label={t('a11y_close')} onPress={() => goBack()} />
        <SegmentedToggle value={type} onChange={switchType} />
        <IconButton icon="mic" label="Use voice" variant="primary" onPress={() => router.replace('/voice')} />
      </View>

      <Pressy onPress={cycleLedger} disabled={ledgers.length < 2} style={[styles.amountBox, { opacity: 1 }]} accessibilityLabel={`${t('amount')}: Rs ${display}`}>
        <Txt size={13} weight={600} color={colors.muted}>
          {t('amount')}
          {ledgers.length > 1 && activeLedger ? ` · ${activeLedger.name}` : ''}
        </Txt>
        <Txt display size={52} weight={800} letterSpacing={-1.4} lineHeight={56} color={amountColor} numberOfLines={1} adjustsFontSizeToFit>
          <Txt display size={26} weight={800} color={amountColor}>
            {'Rs '}
          </Txt>
          {display}
        </Txt>
      </Pressy>

      <CategoryGrid ids={shownIds} value={catId} onPick={(id) => (id === 'more' ? setPicker('category') : pickCategory(id))} />

      <View style={styles.chips}>
        {chips.map((c) => (
          <Pressy key={c.key} onPress={c.onPress} accessibilityLabel={c.label} style={[styles.chip, { flex: c.flex, backgroundColor: colors.surface }]}>
            {c.dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.dot }} /> : <Icon name={c.icon} size={16} color={colors.ink} />}
            <Txt size={13} weight={700} numberOfLines={1} style={{ flexShrink: 1 }}>
              {c.label}
            </Txt>
          </Pressy>
        ))}
      </View>

      <View style={styles.keypad}>
        {[0, 1, 2, 3].map((r) => (
          <View key={r} style={styles.keyRow}>
            {KEYS.slice(r * 3, r * 3 + 3).map((k) => (
              <Pressy
                key={k}
                onPress={() => setAmount((a) => pressKey(a, k))}
                onLongPress={k === 'del' ? () => setAmount('0') : undefined}
                accessibilityLabel={k === 'del' ? 'Delete' : k}
                pressedScale={0.94}
                style={[styles.key, { backgroundColor: colors.surface }]}>
                <Txt display size={24} weight={800}>
                  {k === 'del' ? '⌫' : k}
                </Txt>
              </Pressy>
            ))}
          </View>
        ))}
      </View>

      <PrimaryButton
        label={`Save ${type} · ${categoryLabel(category)}`}
        onPress={() => void save()}
        disabled={saving || !amountPaisa}
      />

      <CategorySheet visible={picker === 'category'} type={type} value={catId} onPick={pickCategory} onClose={() => setPicker(null)} />
      <AccountSheet visible={picker === 'account'} value={accId} onPick={setAccountId} onClose={() => setPicker(null)} title={type === 'income' ? t('row_received_in') : t('pick_account')} />
      <DateSheet visible={picker === 'date'} value={dateIso} onPick={setDateIso} onClose={() => setPicker(null)} />
      <NoteSheet visible={picker === 'note'} value={note} onSave={setNote} onClose={() => setPicker(null)} />
      <NatureSheet visible={picker === 'nature'} value={effectiveNature} onPick={setNature} onClose={() => setPicker(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, gap: 14 },
  header: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amountBox: { alignItems: 'center', gap: 4, paddingTop: 6, paddingBottom: 2 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { height: 42, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 8 },
  keypad: { flex: 1, gap: 8, minHeight: 200 },
  keyRow: { flex: 1, flexDirection: 'row', gap: 8 },
  key: { flex: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
