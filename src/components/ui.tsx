/**
 * Candy Pop building blocks shared by every screen. Sizes, radii and colours
 * follow the design handoff (reference/*.dc.html); colours come from tokens.
 */
import { memo, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { categoryLabel, categoryVisual } from '@/constants/categories';
import { t } from '@/constants/labels';
import type { Category, Transaction, TxType } from '@/db/types';
import { useTheme } from '@/hooks/useTheme';
import { formatNPR, formatSigned } from '@/utils/currency';

import { Icon, type IconName } from './Icon';
import { ToastHost } from './Toast';
import { Txt } from './Txt';

// ---------------------------------------------------------------------------
// Press feedback
// ---------------------------------------------------------------------------

type PressyProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; pressedScale?: number };

/** Pressable with the app's press feel (slight shrink + fade). */
export function Pressy({ style, pressedScale = 0.97, disabled, ...rest }: PressyProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      // Dimming comes BEFORE the caller's style, so a caller can opt out with `opacity: 1`
      // (e.g. the Add amount box, which is only "disabled" because there's one ledger to cycle).
      style={({ pressed }) => [
        disabled ? { opacity: 0.45 } : null,
        style,
        pressed ? { opacity: 0.88, transform: [{ scale: pressedScale }] } : null,
      ]}
    />
  );
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

/** 44×44 square button (close / back / mic shortcut). */
export function IconButton({
  icon,
  label,
  onPress,
  variant = 'surface',
  size = 44,
  iconSize = 22,
  strokeWidth = 2.2,
  children,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  variant?: 'surface' | 'primary' | 'glass';
  size?: number;
  iconSize?: number;
  strokeWidth?: number;
  children?: ReactNode;
}) {
  const { colors, shadow } = useTheme();
  const bg = variant === 'primary' ? colors.primary : variant === 'glass' ? colors.glass16 : colors.surface;
  const fg = variant === 'surface' ? colors.ink : colors.onPrimary;
  return (
    <Pressy
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={{
        width: size,
        height: size,
        borderRadius: size >= 46 ? 16 : 15,
        backgroundColor: bg,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: variant === 'surface' ? shadow.small : undefined,
      }}>
      <Icon name={icon} size={iconSize} color={fg} strokeWidth={strokeWidth} />
      {children}
    </Pressy>
  );
}

/** 56 px primary button with the violet glow. */
export function PrimaryButton({
  label,
  onPress,
  icon,
  disabled,
  style,
  tone = 'primary',
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  tone?: 'primary' | 'danger';
}) {
  const { colors, shadow, radius } = useTheme();
  return (
    <Pressy
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      style={[
        styles.primaryBtn,
        {
          borderRadius: radius.button,
          backgroundColor: tone === 'danger' ? colors.danger : colors.primary,
          boxShadow: disabled || tone === 'danger' ? undefined : shadow.primaryButton,
        },
        style,
      ]}>
      {icon ? <Icon name={icon} size={20} strokeWidth={2.6} color={colors.onPrimary} /> : null}
      <Txt size={16} weight={800} color={colors.onPrimary} numberOfLines={1}>
        {label}
      </Txt>
    </Pressy>
  );
}

/** White button with a 2 px lilac outline (Redo). */
export function OutlineButton({
  label,
  onPress,
  icon,
  style,
  color,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
  color?: string;
}) {
  const { colors, radius } = useTheme();
  const fg = color ?? colors.ink;
  return (
    <Pressy
      onPress={onPress}
      accessibilityLabel={label}
      style={[
        styles.primaryBtn,
        { borderRadius: radius.button, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.outline },
        style,
      ]}>
      {icon ? <Icon name={icon} size={18} strokeWidth={2.2} color={fg} /> : null}
      <Txt size={15} weight={800} color={fg}>
        {label}
      </Txt>
    </Pressy>
  );
}

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

export function SoonBadge({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ backgroundColor: colors.badgeBg, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 }, style]}>
      <Txt size={10} weight={800} color={colors.badgeFg}>
        {t('soon')}
      </Txt>
    </View>
  );
}

export function VoiceBadge() {
  const { colors } = useTheme();
  return (
    <View style={[styles.voiceBadge, { backgroundColor: colors.primarySoft }]}>
      <Icon name="micBadge" size={10} strokeWidth={3} color={colors.primarySoftText} />
      <Txt size={11} weight={700} color={colors.primarySoftText}>
        {t('voice_badge')}
      </Txt>
    </View>
  );
}

/** Rounded-square category icon (44 in rows, 40 on Confirm, 54 in the grid). */
export function CategoryIcon({
  category,
  size = 44,
  iconSize = 22,
  radius = 14,
}: {
  category: Pick<Category, 'key'> | null | undefined;
  size?: number;
  iconSize?: number;
  radius?: number;
}) {
  const v = categoryVisual(category);
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: v.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={v.icon} size={iconSize} color={v.fg} />
    </View>
  );
}

/** Expense / Income pill toggle on a white track. */
export function SegmentedToggle({
  value,
  onChange,
  height = 38,
  padH = 16,
}: {
  value: TxType;
  onChange: (v: TxType) => void;
  height?: number;
  padH?: number;
}) {
  const { colors } = useTheme();
  const item = (type: TxType) => {
    const on = value === type;
    const bg = on ? (type === 'expense' ? colors.expenseChipBg : colors.incomeChipBg) : 'transparent';
    const fg = on ? (type === 'expense' ? colors.expenseChipFg : colors.incomeChipFg) : colors.muted;
    return (
      <Pressy
        key={type}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        onPress={() => onChange(type)}
        pressedScale={0.98}
        style={{ height, paddingHorizontal: padH, borderRadius: 12, backgroundColor: bg, justifyContent: 'center' }}>
        <Txt size={14} weight={800} color={fg}>
          {t(type)}
        </Txt>
      </Pressy>
    );
  };
  return (
    <View accessibilityRole="radiogroup" style={[styles.segment, { backgroundColor: colors.surface }]}>
      {item('expense')}
      {item('income')}
    </View>
  );
}

/** Filter chip: ink when selected, white otherwise. */
export function Chip({
  label,
  selected,
  onPress,
  icon,
  dot,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IconName;
  dot?: string;
}) {
  const { colors } = useTheme();
  const fg = selected ? colors.badgeFg : colors.ink;
  return (
    <Pressy
      onPress={onPress}
      accessibilityState={{ selected: !!selected }}
      style={[styles.chip, { backgroundColor: selected ? colors.badgeBg : colors.surface }]}>
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      {icon ? <Icon name={icon} size={14} color={fg} strokeWidth={2.4} /> : null}
      <Txt size={13} weight={800} color={fg}>
        {label}
      </Txt>
    </Pressy>
  );
}

/** 50×30 switch. */
export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const { colors, shadow } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={8}
      style={{
        width: 50,
        height: 30,
        borderRadius: 999,
        backgroundColor: value ? colors.primary : colors.toggleOff,
        padding: 3,
        alignItems: value ? 'flex-end' : 'flex-start',
      }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.toggleThumb, boxShadow: shadow.toggleThumb }} />
    </Pressable>
  );
}

/** 8 px progress bar; red when over. */
export function ProgressBar({ ratio, color }: { ratio: number; color: string }) {
  const { colors } = useTheme();
  const over = ratio > 1;
  return (
    <View style={{ height: 8, borderRadius: 999, backgroundColor: colors.divider, overflow: 'hidden' }}>
      <View
        style={{
          width: `${Math.min(100, Math.max(0, ratio * 100))}%`,
          height: '100%',
          borderRadius: 999,
          backgroundColor: over ? colors.danger : color,
        }}
      />
    </View>
  );
}

/** "Rs X left" / "92% · almost there" / "Over by Rs X". */
export function StatusPill({ spent, limit }: { spent: number; limit: number }) {
  const { colors } = useTheme();
  const ratio = limit > 0 ? spent / limit : 0;
  let bg = colors.primarySoft;
  let fg = colors.primarySoftText;
  let text = `${formatNPR(limit - spent)} ${t('budget_left')}`;
  if (spent > limit) {
    bg = colors.overPillBg;
    fg = colors.overPillFg;
    text = `Over by ${formatNPR(spent - limit)}`;
  } else if (ratio >= 0.9) {
    bg = colors.warnPillBg;
    fg = colors.warnPillFg;
    text = `${Math.round(ratio * 100)}% · almost there`;
  }
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
      <Txt size={11} weight={800} color={fg}>
        {text}
      </Txt>
    </View>
  );
}

/** Screen title (28 px display) with an optional right-side control. */
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.header}>
      <Txt display size={28} weight={800} letterSpacing={-0.5} accessibilityRole="header">
        {title}
      </Txt>
      {right}
    </View>
  );
}

/** White 40 px pill button with a chevron (month picker, "New"). */
export function PillButton({
  label,
  onPress,
  icon = 'chevronDown',
  iconFirst,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  iconFirst?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors, shadow } = useTheme();
  const ic = <Icon name={icon} size={16} strokeWidth={2.4} color={colors.ink} />;
  return (
    <Pressy
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? label}
      style={[styles.pillBtn, { backgroundColor: colors.surface, boxShadow: shadow.small }]}>
      {iconFirst ? ic : null}
      <Txt size={13} weight={700}>
        {label}
      </Txt>
      {iconFirst ? null : ic}
    </Pressy>
  );
}

/** Section heading (20 px display) with an optional link on the right. */
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionTitle}>
      <Txt display size={20} weight={800} accessibilityRole="header">
        {title}
      </Txt>
      {action && onAction ? (
        <Pressy onPress={onAction} hitSlop={10}>
          <Txt size={13} weight={700} color={colors.primaryText}>
            {action}
          </Txt>
        </Pressy>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Transaction row
// ---------------------------------------------------------------------------

export const ROW_HEIGHT = 64;

/** White row: category tile, title, "Category · time" + Voice badge, signed amount. */
export const TransactionRow = memo(function TransactionRow({
  tx,
  category,
  meta,
  onPress,
}: {
  tx: Transaction;
  category: Category | undefined;
  /** Text after "Category · " (time or date). */
  meta: string;
  onPress?: (tx: Transaction) => void;
}) {
  const { colors } = useTheme();
  const catName = categoryLabel(category);
  const title = tx.note?.trim() || catName;
  return (
    <Pressy
      onPress={onPress ? () => onPress(tx) : undefined}
      disabled={!onPress}
      pressedScale={0.985}
      accessibilityLabel={`${title}, ${catName}, ${formatSigned(tx.amountPaisa, tx.type)}`}
      style={[styles.row, { backgroundColor: colors.surface }, !onPress ? { opacity: 1 } : null]}>
      <CategoryIcon category={category} />
      <View style={styles.rowText}>
        <Txt size={15} weight={700} numberOfLines={1}>
          {title}
        </Txt>
        <View style={styles.rowMeta}>
          <Txt size={12} color={colors.muted} numberOfLines={1} style={{ flexShrink: 1 }}>
            {catName} · {meta}
          </Txt>
          {tx.source === 'voice' ? <VoiceBadge /> : null}
        </View>
      </View>
      <Txt size={15} weight={800} color={tx.type === 'income' ? colors.income : colors.expense} tabular>
        {formatSigned(tx.amountPaisa, tx.type)}
      </Txt>
    </Pressy>
  );
});

// ---------------------------------------------------------------------------
// Card + list rows (Confirm, Profile, Backup)
// ---------------------------------------------------------------------------

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ backgroundColor: colors.surface, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 6 }, style]}>{children}</View>;
}

/** Row inside a Card: tinted icon square, small label over value, chevron or custom right side. */
export function ListRow({
  icon,
  iconBg,
  iconFg,
  label,
  value,
  onPress,
  right,
  last,
  leading,
  disabled,
  valueColor,
}: {
  icon?: IconName;
  iconBg?: string;
  iconFg?: string;
  /** Small caption above the value (Confirm style). Omit for single-line rows. */
  label?: string;
  value: string;
  onPress?: () => void;
  right?: ReactNode;
  last?: boolean;
  leading?: ReactNode;
  disabled?: boolean;
  valueColor?: string;
}) {
  const { colors } = useTheme();
  const body = (
    <>
      {leading ??
        (icon ? (
          <View style={[styles.listIcon, { backgroundColor: iconBg ?? colors.primarySoft }]}>
            <Icon name={icon} size={20} color={iconFg ?? colors.primarySoftText} />
          </View>
        ) : null)}
      <View style={{ flex: 1, gap: 2 }}>
        {label ? (
          <Txt size={12} weight={600} color={colors.muted}>
            {label}
          </Txt>
        ) : null}
        <Txt size={15} weight={700} color={valueColor} numberOfLines={2}>
          {value}
        </Txt>
      </View>
      {right ?? (onPress ? <Icon name="chevronRight" size={18} strokeWidth={2.2} color={colors.muted} /> : null)}
    </>
  );
  const style = [styles.listRow, !last ? { borderBottomWidth: 1, borderBottomColor: colors.divider } : null];
  return onPress ? (
    <Pressy onPress={onPress} disabled={disabled} pressedScale={0.99} accessibilityLabel={label ? `${label}: ${value}` : value} style={style}>
      {body}
    </Pressy>
  ) : (
    <View style={style}>{body}</View>
  );
}

// ---------------------------------------------------------------------------
// Bottom sheet
// ---------------------------------------------------------------------------

/** Slide-up sheet (radius 28) over a dimmed backdrop. Tapping outside closes it. */
export function Sheet({
  visible,
  onClose,
  title,
  children,
  scroll = true,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  scroll?: boolean;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} accessibilityLabel={t('a11y_close')} />
        <View style={{ flex: 1 }} pointerEvents="box-none" />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.bg, paddingBottom: insets.bottom + 20, maxHeight: '88%' },
          ]}>
          <View style={[styles.grabber, { backgroundColor: colors.toggleOff }]} />
          {title ? (
            <View style={styles.sheetHead}>
              <Txt display size={20} weight={800} accessibilityRole="header" style={{ flex: 1 }}>
                {title}
              </Txt>
              <IconButton icon="close" label={t('a11y_close')} onPress={onClose} size={40} iconSize={20} />
            </View>
          ) : null}
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </KeyboardAvoidingView>
      {/* A Modal is its own native window: the root host would be hidden behind it. */}
      <ToastHost inModal />
    </Modal>
  );
}

/** One choice inside a Sheet list. */
export function SheetOption({
  label,
  sub,
  selected,
  onPress,
  leading,
  danger,
}: {
  label: string;
  sub?: string;
  selected?: boolean;
  onPress: () => void;
  leading?: ReactNode;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressy
      onPress={onPress}
      accessibilityState={{ selected: !!selected }}
      pressedScale={0.99}
      style={[
        styles.option,
        { backgroundColor: colors.surface, borderColor: selected ? colors.primary : 'transparent' },
      ]}>
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt size={15} weight={700} color={danger ? colors.danger : colors.ink}>
          {label}
        </Txt>
        {sub ? (
          <Txt size={12} color={colors.muted}>
            {sub}
          </Txt>
        ) : null}
      </View>
      {selected ? <Icon name="check" size={20} strokeWidth={2.6} color={colors.primary} /> : null}
    </Pressy>
  );
}

const styles = StyleSheet.create({
  primaryBtn: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
  voiceBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  segment: { flexDirection: 'row', borderRadius: 16, padding: 4, gap: 4 },
  chip: { height: 38, paddingHorizontal: 14, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6 },
  header: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pillBtn: { height: 40, paddingHorizontal: 14, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 10, paddingLeft: 10, paddingRight: 14, minHeight: ROW_HEIGHT },
  rowText: { flex: 1, gap: 3, minWidth: 0 },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64 },
  listIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 10, gap: 14 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56, borderWidth: 2 },
});

// ---------------------------------------------------------------------------
// Settings rows (Profile / Backup)
// ---------------------------------------------------------------------------

/** Uppercase caption above a settings card. */
export function SettingsCaption({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Txt size={12} weight={800} letterSpacing={0.6} upper color={colors.muted} style={{ marginTop: 4, marginBottom: -6, marginLeft: 4 }}>
      {children}
    </Txt>
  );
}

export function SettingsCard({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 2, paddingHorizontal: 14 }}>{children}</View>;
}

/** 54 px row: 36 px tinted icon, title (+ subtitle), value text and chevron, or a custom control. */
export function SettingRow({
  icon,
  iconBg,
  iconFg,
  title,
  sub,
  value,
  onPress,
  right,
  last,
  danger,
}: {
  icon: IconName;
  iconBg: string;
  iconFg: string;
  title: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  right?: ReactNode;
  last?: boolean;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  const body = (
    <>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={iconFg} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt size={15} weight={700} color={danger ? colors.danger : colors.ink} numberOfLines={1}>
          {title}
        </Txt>
        {sub ? (
          <Txt size={12} color={colors.muted} numberOfLines={2}>
            {sub}
          </Txt>
        ) : null}
      </View>
      {value ? (
        <Txt size={13} weight={600} color={colors.muted} numberOfLines={1} style={{ maxWidth: '45%' }}>
          {value}
        </Txt>
      ) : null}
      {right ?? (onPress ? <Icon name="chevronRight" size={18} strokeWidth={2.2} color={colors.muted} /> : null)}
    </>
  );
  const style = [
    { minHeight: sub ? 60 : 54, paddingVertical: 8, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
    !last ? { borderBottomWidth: 1, borderBottomColor: colors.divider } : null,
  ];
  return onPress ? (
    <Pressy onPress={onPress} pressedScale={0.99} accessibilityLabel={value ? `${title}: ${value}` : title} style={style}>
      {body}
    </Pressy>
  ) : (
    <View style={style}>{body}</View>
  );
}
