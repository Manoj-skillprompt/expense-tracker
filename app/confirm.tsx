import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountSheet, ACCOUNT_ICONS, CategorySheet, DateSheet, LedgerSheet, NatureSheet, NoteSheet, type PickerKind } from '@/components/EntryPickers';
import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { Card, CategoryIcon, IconButton, ListRow, OutlineButton, PrimaryButton, Pressy, SegmentedToggle, Sheet } from '@/components/ui';
import { categoryLabel, GRID_KEYS } from '@/constants/categories';
import { labelFor, natureLabel, t } from '@/constants/labels';
import { useDataVersion } from '@/context/DataContext';
import { useSettings } from '@/context/SettingsContext';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import type { TxType } from '@/db/types';
import { useParserContext } from '@/hooks/useParserContext';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { saveDraft, updateDraft, type Draft, type LearnHint } from '@/services/entries';
import { categoryColors } from '@/theme/tokens';
import { formatNPR, paisaToInput, toPaisa } from '@/utils/currency';
import { dateTimeLabel } from '@/utils/dates';
import { goBack } from '@/utils/nav';
import { parseUtterance, type Confidence } from '@/voice/parse';

export default function ConfirmScreen() {
  const db = useSQLiteContext();
  const toast = useToast();
  const { notifyChanged } = useDataVersion();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string; transcript?: string; source?: string }>();
  const editId = params.id;
  const { calendarMode } = useSettings();
  const { categories, accounts, ledgers, activeLedger, categoryById, accountById, ledgerById } = useReferenceData();
  const ctx = useParserContext();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [confidence, setConfidence] = useState<Confidence | null>(null);
  const [learn, setLearn] = useState<LearnHint | undefined>(undefined);
  const [picker, setPicker] = useState<PickerKind | 'amount'>(null);
  const [saving, setSaving] = useState(false);
  // State updates aren't synchronous: the ref stops a double tap in the same frame.
  const savingRef = useRef(false);
  // New entry: build the draft from the transcript as soon as the parser is ready.
  if (!editId && !draft && ctx) {
    const said = params.transcript ?? '';
    const p = parseUtterance(said, ctx);
    const cat = p.categoryId ? categoryById.get(p.categoryId) : undefined;
    setDraft({
      type: p.type,
      amountPaisa: p.amountPaisa,
      categoryId: p.categoryId,
      accountId: p.accountId,
      note: p.note,
      dateIso: p.dateIso,
      ledgerId: activeLedger?.id ?? null,
      nature: cat?.defaultNature ?? 'need',
      source: params.source === 'manual' ? 'manual' : 'voice',
      transcript: said || null,
    });
    setConfidence(p.confidence);
    setLearn({ keyword: p.learnKeyword, parsedCategoryId: p.categoryId });
    // Low confidence = no amount found: go straight to the amount.
    if (p.amountPaisa === null) setPicker('amount');
  }

  // Edit: load the saved row.
  useEffect(() => {
    if (!editId) return;
    let alive = true;
    void transactionRepo.getById(db, editId).then((tx) => {
      if (!alive) return;
      if (!tx) {
        goBack();
        return;
      }
      setDraft({
        type: tx.type,
        amountPaisa: tx.amountPaisa,
        categoryId: tx.categoryId,
        accountId: tx.accountId,
        note: tx.note ?? '',
        dateIso: tx.dateIso,
        ledgerId: tx.ledgerId,
        nature: tx.spendingNature,
        source: tx.source,
        transcript: tx.transcript,
      });
      setLearn({ keyword: null, parsedCategoryId: tx.categoryId });
    });
    return () => {
      alive = false;
    };
  }, [db, editId]);

  if (!draft) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const category = draft.categoryId ? categoryById.get(draft.categoryId) : undefined;
  const account = draft.accountId ? accountById.get(draft.accountId) : undefined;
  const ledger = draft.ledgerId ? ledgerById.get(draft.ledgerId) : activeLedger;
  const amountColor = draft.type === 'expense' ? colors.expense : colors.income;

  const switchType = (type: TxType) => {
    if (type === draft.type) return;
    const keep = category?.type === type;
    const first = categories.find((c) => c.key === GRID_KEYS[type][0]) ?? categories.find((c) => c.type === type);
    const next = keep ? category : first;
    set({ type, categoryId: next?.id ?? null, nature: next?.defaultNature ?? draft.nature });
  };

  const save = async () => {
    if (!draft.amountPaisa) {
      setPicker('amount');
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      if (editId) {
        // Correcting a voice entry's category teaches the parser that word too.
        const editLearn =
          draft.transcript && ctx
            ? { keyword: parseUtterance(draft.transcript, ctx).learnKeyword, parsedCategoryId: learn?.parsedCategoryId ?? null }
            : undefined;
        const learned = await updateDraft(db, editId, draft, editLearn);
        notifyChanged();
        goBack();
        toast(learned ? t('saved_learned') : t('saved'));
      } else {
        const { tx, learned } = await saveDraft(db, draft, learn);
        notifyChanged();
        goBack();
        toast(learned ? t('saved_learned') : t('saved'), {
          action: { label: t('undo'), onPress: () => void transactionRepo.remove(db, tx.id).then(notifyChanged) },
        });
      }
    } catch {
      savingRef.current = false;
      setSaving(false);
      toast('Could not save. Please try again.', { tone: 'error' });
    }
  };

  const remove = () => {
    if (!editId) return;
    Alert.alert(t('delete_confirm'), undefined, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          const snapshot = await transactionRepo.getById(db, editId);
          await transactionRepo.remove(db, editId);
          notifyChanged();
          goBack();
          toast(t('deleted'), {
            action: snapshot
              ? {
                  label: t('undo'),
                  onPress: () => void transactionRepo.restore(db, snapshot).then(notifyChanged),
                }
              : undefined,
          });
        },
      },
    ]);
  };

  const conf = confidence === 'high';
  const close = () => setPicker(null);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12 }}>
      <View style={[styles.header, { paddingHorizontal: 20 }]}>
        <IconButton icon="chevronLeft" label={t('a11y_back')} onPress={() => goBack()} />
        <Txt size={16} weight={800} accessibilityRole="header">
          {editId ? t('edit_title') : t('review_title')}
        </Txt>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20, gap: 16 }} showsVerticalScrollIndicator={false}>
        {draft.transcript ? (
          <View style={[styles.said, { backgroundColor: colors.primarySoft }]}>
            <View style={[styles.saidIcon, { backgroundColor: colors.primary }]}>
              <Icon name={draft.source === 'voice' ? 'mic' : 'keyboard'} size={18} strokeWidth={2.2} color={colors.onPrimary} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Txt size={12} weight={700} color={colors.primarySoftText}>
                {t('you_said')}
              </Txt>
              <Txt size={15} weight={600} lineHeight={21}>
                “{draft.transcript}”
              </Txt>
            </View>
          </View>
        ) : null}

        <View style={styles.amountBlock}>
          <SegmentedToggle value={draft.type} onChange={switchType} height={40} padH={20} />
          <Pressy onPress={() => setPicker('amount')} accessibilityLabel={`${t('amount')}: ${draft.amountPaisa ? formatNPR(draft.amountPaisa) : '—'}`}>
            <Txt display size={56} weight={800} letterSpacing={-1.5} lineHeight={60} color={draft.amountPaisa ? amountColor : colors.muted} numberOfLines={1} adjustsFontSizeToFit>
              {draft.amountPaisa ? formatNPR(draft.amountPaisa) : 'Rs —'}
            </Txt>
          </Pressy>
          {confidence ? (
            <View style={[styles.conf, { backgroundColor: conf ? colors.okPillBg : colors.warnPillBg }]}>
              <Icon name={conf ? 'check' : 'alert'} size={14} strokeWidth={2.6} color={conf ? colors.okPillFg : colors.warnPillFg} />
              <Txt size={12} weight={700} color={conf ? colors.okPillFg : colors.warnPillFg}>
                {conf ? t('conf_high') : t('conf_check')}
              </Txt>
            </View>
          ) : null}
        </View>

        <Card>
          <ListRow
            leading={<CategoryIcon category={category} size={40} iconSize={20} radius={13} />}
            label={t('row_category')}
            value={categoryLabel(category)}
            onPress={() => setPicker('category')}
          />
          <ListRow
            icon="pencil"
            iconBg={categoryColors.shopping.bg}
            iconFg={categoryColors.shopping.fg}
            label={t('row_note')}
            value={draft.note || t('no_note')}
            valueColor={draft.note ? undefined : colors.muted}
            onPress={() => setPicker('note')}
          />
          <ListRow
            icon="calendar"
            iconBg={categoryColors.transport.bg}
            iconFg={categoryColors.transport.fg}
            label={t('row_date')}
            value={dateTimeLabel(draft.dateIso, calendarMode)}
            onPress={() => setPicker('date')}
          />
          <ListRow
            icon={ACCOUNT_ICONS[account?.key ?? ''] ?? 'cash'}
            iconBg={categoryColors.health.bg}
            iconFg={categoryColors.health.fg}
            label={draft.type === 'income' ? t('row_received_in') : t('row_paid_with')}
            value={account ? labelFor(account.key, account.name) : '—'}
            onPress={() => setPicker('account')}
            last={draft.type === 'income' && ledgers.length < 2}
          />
          {draft.type === 'expense' ? (
            <ListRow
              leading={
                <View style={[styles.natureIcon, { backgroundColor: colors.primarySoft }]}>
                  <View style={{ width: 14, height: 14, borderRadius: 5, backgroundColor: colors[draft.nature] }} />
                </View>
              }
              label={t('row_nature')}
              value={natureLabel(draft.nature)}
              onPress={() => setPicker('nature')}
              last={ledgers.length < 2}
            />
          ) : null}
          {ledgers.length > 1 ? (
            <ListRow icon="book" label={t('row_ledger')} value={ledger?.name ?? '—'} onPress={() => setPicker('ledger')} last />
          ) : null}
        </Card>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        {editId ? (
          <OutlineButton label={t('delete')} icon="trash" color={colors.danger} onPress={remove} style={{ flexBasis: 120, flexGrow: 0 }} />
        ) : (
          <OutlineButton label={t('redo')} icon="mic" onPress={() => router.replace('/voice')} style={{ flexBasis: 120, flexGrow: 0 }} />
        )}
        <PrimaryButton
          label={editId ? t('save_changes') : draft.type === 'income' ? t('save_income') : t('save_expense')}
          icon="check"
          onPress={() => void save()}
          disabled={saving}
          style={{ flex: 1 }}
        />
      </View>

      <AmountSheet
        visible={picker === 'amount'}
        value={draft.amountPaisa}
        onSave={(p) => set({ amountPaisa: p })}
        onClose={close}
      />
      <CategorySheet
        visible={picker === 'category'}
        type={draft.type}
        value={draft.categoryId}
        onPick={(id) => set({ categoryId: id, nature: categoryById.get(id)?.defaultNature ?? draft.nature })}
        onClose={close}
      />
      <NoteSheet visible={picker === 'note'} value={draft.note} onSave={(note) => set({ note })} onClose={close} />
      <DateSheet visible={picker === 'date'} value={draft.dateIso} onPick={(dateIso) => set({ dateIso })} onClose={close} />
      <AccountSheet
        visible={picker === 'account'}
        value={draft.accountId ?? accounts[0]?.id ?? null}
        onPick={(accountId) => set({ accountId })}
        onClose={close}
        title={draft.type === 'income' ? t('row_received_in') : t('row_paid_with')}
      />
      <NatureSheet visible={picker === 'nature'} value={draft.nature} onPick={(nature) => set({ nature })} onClose={close} />
      <LedgerSheet visible={picker === 'ledger'} value={ledger?.id ?? null} onPick={(ledgerId) => set({ ledgerId })} onClose={close} />
    </View>
  );
}

function AmountSheet({ visible, value, onSave, onClose }: { visible: boolean; value: number | null; onSave: (p: number) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const toast = useToast();
  const [text, setText] = useState('');
  const [was, setWas] = useState(false);
  if (visible !== was) {
    setWas(visible);
    if (visible) setText(value ? paisaToInput(value) : '');
  }
  const done = () => {
    const p = toPaisa(text);
    if (p === null || p <= 0) {
      toast(t('need_amount'), { tone: 'error' });
      return;
    }
    onSave(p);
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('pick_amount')} scroll={false}>
      <View style={[styles.amountInput, { backgroundColor: colors.surface }]}>
        <Txt display size={26} weight={800} color={colors.muted}>
          Rs
        </Txt>
        <TextInput
          value={text}
          onChangeText={(v) => setText(v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 12))}
          keyboardType="decimal-pad"
          autoFocus
          placeholder="0"
          placeholderTextColor={colors.muted}
          onSubmitEditing={done}
          accessibilityLabel={t('pick_amount')}
          style={{ flex: 1, fontSize: 36, color: colors.ink, fontFamily: 'BricolageGrotesque_800ExtraBold', paddingVertical: 0 }}
        />
      </View>
      <PrimaryButton label={t('done')} icon="check" onPress={done} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  said: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 20, padding: 14 },
  saidIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  amountBlock: { alignItems: 'center', gap: 12, paddingVertical: 6 },
  conf: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  natureIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 10 },
  amountInput: { borderRadius: 20, paddingHorizontal: 16, height: 72, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
