/** Sheets used by Add and Confirm: category, account, date, note, spending type, ledger. */
import { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { categoryLabel } from '@/constants/categories';
import { labelFor, natureLabel, t } from '@/constants/labels';
import { useSettings } from '@/context/SettingsContext';
import { SPENDING_NATURES, type SpendingNature, type TxType } from '@/db/types';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { formatDate } from '@/utils/bsDate';
import { dayLabel } from '@/utils/dates';

import { Icon, type IconName } from './Icon';
import { Txt } from './Txt';
import { CategoryIcon, PrimaryButton, Pressy, Sheet, SheetOption } from './ui';

export type PickerKind = 'category' | 'account' | 'date' | 'note' | 'nature' | 'ledger' | null;

export const ACCOUNT_ICONS: Record<string, IconName> = { acc_cash: 'cash', acc_bank: 'business', acc_wallet: 'layers' };

/** 4-column category grid (54 px tiles, selected ring). */
export function CategoryGrid({
  ids,
  value,
  onPick,
}: {
  ids: (string | 'more')[];
  value: string | null;
  onPick: (id: string | 'more') => void;
}) {
  const { colors } = useTheme();
  const { categoryById } = useReferenceData();
  return (
    <View style={styles.grid}>
      {ids.map((id) => {
        const cat: { key: string; name: string } | undefined = id === 'more' ? { key: 'cat_more', name: t('cat_more') } : categoryById.get(id);
        const on = id === value;
        return (
          <Pressy
            key={id}
            onPress={() => onPick(id)}
            accessibilityState={{ selected: on }}
            accessibilityLabel={id === 'more' ? t('cat_more') : categoryLabel(cat)}
            pressedScale={0.95}
            style={styles.cell}>
            <View style={{ borderRadius: 18, boxShadow: on ? `0 0 0 3px ${colors.bg}, 0 0 0 5px ${colors.primary}` : undefined }}>
              <CategoryIcon category={id === 'more' ? null : cat} size={54} iconSize={24} radius={18} />
            </View>
            <Txt size={12} weight={700} numberOfLines={1}>
              {id === 'more' ? t('cat_more') : categoryLabel(cat)}
            </Txt>
          </Pressy>
        );
      })}
    </View>
  );
}

export function CategorySheet({
  visible,
  type,
  value,
  onPick,
  onClose,
}: {
  visible: boolean;
  type: TxType;
  value: string | null;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const { categories } = useReferenceData();
  const ids = categories.filter((c) => c.type === type).map((c) => c.id);
  return (
    <Sheet visible={visible} onClose={onClose} title={t('pick_category')}>
      <CategoryGrid
        ids={ids}
        value={value}
        onPick={(id) => {
          if (id !== 'more') onPick(id);
          onClose();
        }}
      />
    </Sheet>
  );
}

export function AccountSheet({ visible, value, onPick, onClose, title }: { visible: boolean; value: string | null; onPick: (id: string) => void; onClose: () => void; title?: string }) {
  const { colors } = useTheme();
  const { accounts } = useReferenceData();
  return (
    <Sheet visible={visible} onClose={onClose} title={title ?? t('pick_account')}>
      {accounts.map((a) => (
        <SheetOption
          key={a.id}
          label={labelFor(a.key, a.name)}
          selected={a.id === value}
          leading={
            <View style={[styles.lead, { backgroundColor: colors.primarySoft }]}>
              <Icon name={ACCOUNT_ICONS[a.key] ?? 'cash'} size={20} color={colors.primarySoftText} />
            </View>
          }
          onPress={() => {
            onPick(a.id);
            onClose();
          }}
        />
      ))}
    </Sheet>
  );
}

/** Last 30 days; the time of day of the current value is kept. */
export function DateSheet({ visible, value, onPick, onClose }: { visible: boolean; value: string; onPick: (iso: string) => void; onClose: () => void }) {
  const { calendarMode } = useSettings();
  const days = useMemo(() => {
    if (!visible) return [];
    const now = new Date();
    return Array.from({ length: 30 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      return d;
    });
  }, [visible]);
  const current = new Date(value);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('pick_date')}>
      {days.map((d) => (
        <SheetOption
          key={d.toISOString()}
          label={dayLabel(d, calendarMode)}
          sub={formatDate(d, calendarMode)}
          selected={sameDay(d, current)}
          onPress={() => {
            const out = new Date(d);
            const now = new Date();
            // Today keeps the clock time; earlier days keep the entry's time.
            const src = sameDay(d, now) && !sameDay(current, now) ? now : current;
            out.setHours(src.getHours(), src.getMinutes(), 0, 0);
            onPick((out > now ? now : out).toISOString());
            onClose();
          }}
        />
      ))}
    </Sheet>
  );
}

export function NoteSheet({ visible, value, onSave, onClose }: { visible: boolean; value: string; onSave: (note: string) => void; onClose: () => void }) {
  const { colors } = useTheme();
  const [text, setText] = useState(value);
  const [was, setWas] = useState(false);
  if (visible !== was) {
    setWas(visible);
    if (visible) setText(value);
  }
  return (
    <Sheet visible={visible} onClose={onClose} title={t('pick_note')} scroll={false}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={t('no_note')}
        placeholderTextColor={colors.muted}
        autoFocus
        maxLength={140}
        returnKeyType="done"
        onSubmitEditing={() => {
          onSave(text.trim());
          onClose();
        }}
        accessibilityLabel={t('pick_note')}
        style={[styles.note, { backgroundColor: colors.surface, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold' }]}
      />
      <PrimaryButton
        label={t('done')}
        icon="check"
        onPress={() => {
          onSave(text.trim());
          onClose();
        }}
      />
    </Sheet>
  );
}

const NATURE_SUB: Record<SpendingNature, string> = {
  must: 'Rent, bills, loan EMI — can’t skip',
  need: 'Food, transport, health — needed, can trim',
  want: 'Eating out, shopping, fun — optional',
};

export function NatureSheet({ visible, value, onPick, onClose }: { visible: boolean; value: SpendingNature; onPick: (n: SpendingNature) => void; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('row_nature')}>
      {SPENDING_NATURES.map((n) => (
        <SheetOption
          key={n}
          label={natureLabel(n)}
          sub={NATURE_SUB[n]}
          selected={n === value}
          leading={<View style={{ width: 14, height: 14, borderRadius: 5, backgroundColor: colors[n] }} />}
          onPress={() => {
            onPick(n);
            onClose();
          }}
        />
      ))}
    </Sheet>
  );
}

export function LedgerSheet({ visible, value, onPick, onClose }: { visible: boolean; value: string | null; onPick: (id: string) => void; onClose: () => void }) {
  const { ledgers } = useReferenceData();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('pick_ledger')}>
      {ledgers.map((l) => (
        <SheetOption
          key={l.id}
          label={l.name}
          selected={l.id === value}
          onPress={() => {
            onPick(l.id);
            onClose();
          }}
        />
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10 },
  cell: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: 4 },
  lead: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  note: { borderRadius: 18, paddingHorizontal: 16, height: 56, fontSize: 16 },
});
