import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { Txt } from '@/components/Txt';
import { CategoryIcon, IconButton, PrimaryButton, Pressy, SegmentedToggle, SettingsCaption, Sheet } from '@/components/ui';
import { categoryLabel } from '@/constants/categories';
import { labelFor, natureLabel, t } from '@/constants/labels';
import { useDataVersion } from '@/context/DataContext';
import { categoryRepo } from '@/db/repositories/categoryRepo';
import { SPENDING_NATURES, type Category, type SpendingNature, type TxType } from '@/db/types';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { goBack } from '@/utils/nav';

/** Built-in categories have a translated label; only user-made ones can be renamed. */
const isCustom = (c: Category) => labelFor(c.key, null) === c.key;

export default function CategoriesScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { notifyChanged } = useDataVersion();
  const { categories } = useReferenceData();
  const [editing, setEditing] = useState<{ type: TxType; category?: Category } | null>(null);

  const setNature = async (c: Category, n: SpendingNature) => {
    if (c.defaultNature === n) return;
    await categoryRepo.setNature(db, c.id, n);
    notifyChanged();
  };

  const section = (type: TxType) => (
    <View style={{ gap: 8 }}>
      <SettingsCaption>{type === 'expense' ? t('cat_expense_section') : t('cat_income_section')}</SettingsCaption>
      <View style={{ height: 6 }} />
      {categories
        .filter((c) => c.type === type)
        .map((c) => (
          <View key={c.id} style={[styles.row, { backgroundColor: colors.surface }]}>
            <CategoryIcon category={c} size={42} iconSize={20} />
            <Pressy
              onPress={isCustom(c) ? () => setEditing({ type, category: c }) : undefined}
              disabled={!isCustom(c)}
              style={{ flex: 1, opacity: 1 }}
              accessibilityLabel={isCustom(c) ? `Rename ${categoryLabel(c)}` : categoryLabel(c)}>
              <Txt size={15} weight={700} numberOfLines={1}>
                {categoryLabel(c)}
              </Txt>
            </Pressy>
            {type === 'expense' ? (
              <View style={[styles.natures, { backgroundColor: colors.bg }]} accessibilityRole="radiogroup">
                {SPENDING_NATURES.map((n) => {
                  const on = c.defaultNature === n;
                  return (
                    <Pressy
                      key={n}
                      onPress={() => void setNature(c, n)}
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${categoryLabel(c)}: ${natureLabel(n)}`}
                      pressedScale={0.95}
                      style={[styles.nature, { backgroundColor: on ? colors[n] : 'transparent' }]}>
                      <Txt size={12} weight={800} color={on ? (n === 'must' ? colors.onPrimary : colors.inkCard) : colors.muted}>
                        {natureLabel(n)}
                      </Txt>
                    </Pressy>
                  );
                })}
              </View>
            ) : null}
          </View>
        ))}
      <Pressy onPress={() => setEditing({ type })} style={[styles.add, { borderColor: colors.outline }]}>
        <Icon name="plus" size={18} strokeWidth={2.6} color={colors.primaryText} />
        <Txt size={14} weight={800} color={colors.primaryText}>
          New {type} category
        </Txt>
      </Pressy>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 12 }}>
      <View style={[styles.header, { paddingHorizontal: 20 }]}>
        <IconButton icon="chevronLeft" label={t('a11y_back')} onPress={() => goBack()} />
        <Txt size={17} weight={800} accessibilityRole="header">
          {t('categories_title')}
        </Txt>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
        <Txt size={13} color={colors.muted}>
          {t('categories_hint')}
        </Txt>
        {section('expense')}
        {section('income')}
      </ScrollView>
      <CategoryEditSheet editing={editing} onClose={() => setEditing(null)} />
    </View>
  );
}

function CategoryEditSheet({ editing, onClose }: { editing: { type: TxType; category?: Category } | null; onClose: () => void }) {
  const db = useSQLiteContext();
  const toast = useToast();
  const { colors } = useTheme();
  const { notifyChanged } = useDataVersion();
  const [name, setName] = useState('');
  const [type, setType] = useState<TxType>('expense');
  const [was, setWas] = useState<typeof editing>(null);
  if (editing !== was) {
    setWas(editing);
    if (editing) {
      setName(editing.category?.name ?? '');
      setType(editing.type);
    }
  }
  // Stays set after a successful save so a tap during the closing animation can't create a twin;
  // cleared each time the sheet opens.
  const saving = useRef(false);
  useEffect(() => {
    if (editing) saving.current = false;
  }, [editing]);
  const save = async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      if (editing?.category) await categoryRepo.rename(db, editing.category.id, name);
      else await categoryRepo.create(db, name, type);
      notifyChanged();
      onClose();
      toast(t('saved'));
    } catch {
      saving.current = false;
      toast('Enter a name', { tone: 'error' });
    }
  };
  return (
    <Sheet visible={!!editing} onClose={onClose} title={editing?.category ? 'Rename category' : 'New category'} scroll={false}>
      {editing?.category ? null : (
        <View style={{ alignItems: 'center' }}>
          <SegmentedToggle value={type} onChange={setType} />
        </View>
      )}
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="Category name"
        placeholderTextColor={colors.muted}
        autoFocus
        maxLength={30}
        autoCapitalize="sentences"
        returnKeyType="done"
        onSubmitEditing={() => void save()}
        accessibilityLabel="Category name"
        style={[styles.input, { backgroundColor: colors.surface, color: colors.ink, fontFamily: 'PlusJakartaSans_700Bold' }]}
      />
      <PrimaryButton label={t('save')} icon="check" onPress={() => void save()} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { borderRadius: 20, paddingVertical: 10, paddingLeft: 10, paddingRight: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  natures: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 2 },
  nature: { height: 30, paddingHorizontal: 8, borderRadius: 9, justifyContent: 'center' },
  add: { height: 48, borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  input: { height: 56, borderRadius: 18, paddingHorizontal: 16, fontSize: 16 },
});
