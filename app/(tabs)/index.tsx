import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NAV_HEIGHT } from '@/components/BottomNav';
import { Icon, type IconName } from '@/components/Icon';
import { Txt } from '@/components/Txt';
import { Pressy, SectionTitle, Sheet, SoonBadge, TransactionRow } from '@/components/ui';
import { categoryLabel } from '@/constants/categories';
import { t } from '@/constants/labels';
import { useSettings } from '@/context/SettingsContext';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import type { Transaction } from '@/db/types';
import { useBackupStatus } from '@/hooks/useBackupStatus';
import { useBudgets } from '@/hooks/useBudgets';
import { useCycle } from '@/hooks/useCycle';
import { useQuery } from '@/hooks/useQuery';
import { useReferenceData } from '@/hooks/useReferenceData';
import { useTheme } from '@/hooks/useTheme';
import { categoryColors } from '@/theme/tokens';
import { snoozeReminder } from '@/services/autoBackup';
import { backupReminder, formatAgo, snoozeUntil } from '@/utils/backupReminder';
import { alertLevel } from '@/utils/budgets';
import { formatNPR, splitNPR } from '@/utils/currency';
import { greetingKey, rowMeta } from '@/utils/dates';

export default function HomeScreen() {
  const { colors, shadow } = useTheme();
  const insets = useSafeAreaInsets();
  const { userName, calendarMode, setActiveLedgerId } = useSettings();
  const { activeLedger, ledgers, categoryById } = useReferenceData();
  const cycle = useCycle();
  const ledgerId = activeLedger?.id ?? null;
  const [notifOpen, setNotifOpen] = useState(false);

  const { data } = useQuery(
    async (db) => {
      const [all, inCycle, recent] = await Promise.all([
        transactionRepo.summary(db, { ledgerId }),
        transactionRepo.totalsInRange(db, cycle.startIso, cycle.endIso, ledgerId),
        transactionRepo.list(db, { ledgerId, limit: 3 }),
      ]);
      return { balance: all.incomePaisa - all.expensePaisa, ...inCycle, recent };
    },
    [ledgerId, cycle.startIso, cycle.endIso],
  );

  const notices = useNotices();
  const name = userName.trim() || t('default_name');
  const balance = splitNPR(data?.balance ?? 0);

  const cycleLedger = () => {
    if (ledgers.length < 2 || !activeLedger) return;
    const i = ledgers.findIndex((l) => l.id === activeLedger.id);
    setActiveLedgerId(ledgers[(i + 1) % ledgers.length].id);
  };
  const openTx = (tx: Transaction) => router.push({ pathname: '/confirm', params: { id: tx.id } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: NAV_HEIGHT + insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Pressy onPress={() => router.push('/profile')} accessibilityLabel={t('profile_title')} style={styles.headerLeft}>
            <View style={[styles.avatar, { backgroundColor: colors.avatarBg }]}>
              <Txt display size={20} weight={800} color={colors.avatarFg}>
                {name.charAt(0).toUpperCase()}
              </Txt>
            </View>
            <View style={{ gap: 2 }}>
              <Txt size={13} weight={500} color={colors.muted}>
                {t(greetingKey())}
              </Txt>
              <Txt size={18} weight={800} numberOfLines={1}>
                {name}
              </Txt>
            </View>
          </Pressy>
          <Pressy
            onPress={() => setNotifOpen(true)}
            accessibilityLabel={notices.length ? `${t('a11y_notifications')}, ${notices.length}` : t('a11y_notifications')}
            style={[styles.bell, { backgroundColor: colors.surface, boxShadow: shadow.small }]}>
            <Icon name="bell" size={22} color={colors.ink} />
            {notices.length ? <View style={[styles.dot, { backgroundColor: colors.notifDot, borderColor: colors.surface }]} /> : null}
          </Pressy>
        </View>

        {/* Balance card */}
        <View style={[styles.balance, { backgroundColor: colors.primary, boxShadow: shadow.balance }]}>
          <View style={[styles.deco, { width: 170, height: 170, right: -60, top: -70, backgroundColor: colors.sunDeep }]} />
          <View style={[styles.deco, { width: 90, height: 90, right: 70, top: -45, backgroundColor: colors.pink }]} />
          <View style={styles.balanceTop}>
            <Pressy onPress={cycleLedger} disabled={ledgers.length < 2} style={{ opacity: 0.9, flexShrink: 1 }} accessibilityLabel={`${t('balance_total')}, ${activeLedger?.name ?? ''}`}>
              <Txt size={14} weight={600} color={colors.onPrimary} numberOfLines={1}>
                {t('balance_total')}
                {ledgers.length > 1 && activeLedger ? ` · ${activeLedger.name}` : ''}
              </Txt>
            </Pressy>
            <View style={[styles.monthPill, { backgroundColor: colors.surface }]}>
              <Txt size={12} weight={700} color={colors.ink} numberOfLines={1}>
                {cycle.todayLabel}
              </Txt>
            </View>
          </View>
          <Txt display size={40} weight={800} letterSpacing={-1} lineHeight={44} color={colors.onPrimary} adjustsFontSizeToFit numberOfLines={1}>
            {balance.whole}
            <Txt display size={22} weight={800} color={colors.onPrimary} style={{ opacity: 0.8 }}>
              {balance.fraction}
            </Txt>
          </Txt>
          <View style={styles.tiles}>
            <MiniTile icon="arrowIn" label={t('income')} value={formatNPR(data?.incomePaisa ?? 0)} bg={colors.incomeChipBg} fg={colors.incomeChipFg} />
            <MiniTile icon="arrowOut" label={t('expense')} value={formatNPR(data?.expensePaisa ?? 0)} bg={colors.expenseChipBg} fg={colors.expenseChipFg} />
          </View>
        </View>

        {/* Voice banner */}
        <Pressy onPress={() => router.push('/voice')} accessibilityLabel={t('banner_title')} style={[styles.banner, { backgroundColor: colors.sun }]}>
          <View style={[styles.bannerIcon, { backgroundColor: colors.inkCard }]}>
            <Icon name="mic" size={22} color={colors.sun} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt size={15} weight={800} color={colors.inkCard}>
              {t('banner_title')}
            </Txt>
            <Txt size={13} color={colors.bannerSub}>
              {t('banner_sub')}
            </Txt>
          </View>
          <Icon name="chevronRight" size={20} strokeWidth={2.2} color={colors.inkCard} />
        </Pressy>

        {/* Quick actions */}
        <View style={styles.quick}>
          <QuickAction icon="minus" label={t('qa_expense')} bg={colors.expenseChipBg} fg={colors.expenseChipFg} onPress={() => router.push({ pathname: '/add', params: { type: 'expense' } })} />
          <QuickAction icon="plus" label={t('qa_income')} bg={colors.incomeChipBg} fg={colors.incomeChipFg} onPress={() => router.push({ pathname: '/add', params: { type: 'income' } })} />
          <QuickAction icon="target" label={t('qa_budget')} bg={categoryColors.transport.bg} fg={categoryColors.transport.fg} onPress={() => router.navigate('/budgets')} />
          <QuickAction icon="scan" label={t('qa_scan')} bg={categoryColors.fun.bg} fg={categoryColors.fun.fg} soon />
        </View>

        {/* Recent */}
        <SectionTitle title={t('recent')} action={t('see_all')} onAction={() => router.navigate('/activity')} />
        <View style={{ gap: 8 }}>
          {data && data.recent.length === 0 ? (
            <View style={[styles.empty, { backgroundColor: colors.surface }]}>
              <Icon name="mic" size={22} color={colors.primaryText} />
              <Txt size={14} color={colors.muted} style={{ flex: 1 }}>
                {t('empty_home')}
              </Txt>
            </View>
          ) : (
            data?.recent.map((tx) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                category={tx.categoryId ? categoryById.get(tx.categoryId) : undefined}
                meta={rowMeta(tx.dateIso, calendarMode)}
                onPress={openTx}
              />
            ))
          )}
        </View>
      </ScrollView>

      <NotificationsSheet visible={notifOpen} onClose={() => setNotifOpen(false)} notices={notices} />
    </View>
  );
}

function MiniTile({ icon, label, value, bg, fg }: { icon: IconName; label: string; value: string; bg: string; fg: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.mini, { backgroundColor: colors.glass16 }]}>
      <View style={[styles.miniIcon, { backgroundColor: bg }]}>
        <Icon name={icon} size={18} strokeWidth={2.4} color={fg} />
      </View>
      <View style={{ flexShrink: 1 }}>
        <Txt size={12} color={colors.onPrimary} style={{ opacity: 0.9 }}>
          {label}
        </Txt>
        <Txt size={15} weight={800} color={colors.onPrimary} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Txt>
      </View>
    </View>
  );
}

function QuickAction({
  icon,
  label,
  bg,
  fg,
  onPress,
  soon,
}: {
  icon: IconName;
  label: string;
  bg: string;
  fg: string;
  onPress?: () => void;
  soon?: boolean;
}) {
  return (
    <Pressy
      onPress={onPress}
      disabled={soon}
      accessibilityLabel={soon ? `${label}, ${t('soon')}` : label}
      style={[styles.qa, soon ? { opacity: 1 } : null]}>
      <View style={[styles.qaIcon, { backgroundColor: bg }]}>
        <Icon name={icon} size={24} strokeWidth={icon === 'minus' || icon === 'plus' ? 2.2 : 2} color={fg} />
      </View>
      <Txt size={12} weight={700}>
        {label}
      </Txt>
      {soon ? <SoonBadge style={{ position: 'absolute', top: -6, right: 2 }} /> : null}
    </Pressy>
  );
}

// ---------------------------------------------------------------------------
// Bell: backup reminder + budget alerts
// ---------------------------------------------------------------------------

interface Notice {
  key: string;
  icon: IconName;
  tint: { bg: string; fg: string };
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
  secondary?: { label: string; onPress: () => void };
}

function useNotices(): Notice[] {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const backup = useBackupStatus();
  const { summary } = useBudgets();
  const { categoryById } = useReferenceData();
  const out: Notice[] = [];

  if (backup.loaded) {
    const r = backupReminder({ now: new Date(), transactionCount: backup.transactionCount, lastBackupAt: backup.lastBackupAt, snoozeUntil: backup.snoozeUntil });
    if (r.show) {
      out.push({
        key: 'backup',
        icon: 'cloud',
        tint: { bg: colors.primarySoft, fg: colors.primarySoftText },
        title: r.daysSince === null ? t('notif_backup_never') : `${t('notif_backup_old')} ${formatAgo(backup.lastBackupAt)}`,
        body: `${backup.transactionCount} ${backup.transactionCount === 1 ? 'entry' : 'entries'} live only on this phone.`,
        action: { label: t('notif_backup_action'), onPress: () => router.push('/backup') },
        secondary: { label: t('notif_later'), onPress: () => void snoozeReminder(db, snoozeUntil(new Date())) },
      });
    }
  }
  if (summary) {
    const items = summary.rows.map((row) => ({
      key: row.budget.id,
      name: categoryLabel(categoryById.get(row.budget.categoryId ?? '')),
      spent: row.spent,
      limit: row.limit,
    }));
    if (summary.hasOverall) items.unshift({ key: 'bud_overall', name: t('budget_overall'), spent: summary.totalSpent, limit: summary.totalLimit });
    for (const it of items) {
      const level = alertLevel(it.limit > 0 ? it.spent / it.limit : 0);
      if (level === null) continue;
      const over = level === 100;
      out.push({
        key: it.key,
        icon: 'alert',
        tint: over ? { bg: colors.overPillBg, fg: colors.overPillFg } : { bg: colors.warnPillBg, fg: colors.warnPillFg },
        title: `${it.name} ${over ? t('notif_budget_over') : `${Math.round((it.spent / it.limit) * 100)}% ${t('notif_budget_near')}`}`,
        body: `${formatNPR(it.spent)} of ${formatNPR(it.limit)}`,
        action: { label: t('tab_budgets'), onPress: () => router.navigate('/budgets') },
      });
    }
  }
  return out;
}

function NotificationsSheet({ visible, onClose, notices }: { visible: boolean; onClose: () => void; notices: Notice[] }) {
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('notif_title')}>
      {notices.length === 0 ? (
        <View style={[styles.notice, { backgroundColor: colors.surface, alignItems: 'center' }]}>
          <View style={[styles.noticeIcon, { backgroundColor: colors.okPillBg }]}>
            <Icon name="check" size={20} strokeWidth={2.6} color={colors.okPillFg} />
          </View>
          <Txt size={15} weight={700}>
            {t('notif_empty')}
          </Txt>
        </View>
      ) : (
        notices.map((n) => (
          <View key={n.key} style={[styles.notice, { backgroundColor: colors.surface }]}>
            <View style={[styles.noticeIcon, { backgroundColor: n.tint.bg }]}>
              <Icon name={n.icon} size={20} color={n.tint.fg} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt size={15} weight={700}>
                {n.title}
              </Txt>
              <Txt size={13} color={colors.muted}>
                {n.body}
              </Txt>
              <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
                {n.action ? (
                  <Pressy
                    hitSlop={10}
                    onPress={() => {
                      onClose();
                      n.action?.onPress();
                    }}>
                    <Txt size={13} weight={800} color={colors.primaryText}>
                      {n.action.label}
                    </Txt>
                  </Pressy>
                ) : null}
                {n.secondary ? (
                  <Pressy hitSlop={10} onPress={n.secondary.onPress}>
                    <Txt size={13} weight={700} color={colors.muted}>
                      {n.secondary.label}
                    </Txt>
                  </Pressy>
                ) : null}
              </View>
            </View>
          </View>
        ))
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, gap: 14 },
  header: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  avatar: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bell: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 11, right: 12, width: 9, height: 9, borderRadius: 5, borderWidth: 2, boxSizing: 'content-box' },
  balance: { borderRadius: 28, padding: 22, gap: 16, overflow: 'hidden' },
  deco: { position: 'absolute', borderRadius: 999 },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  monthPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  tiles: { flexDirection: 'row', gap: 10 },
  mini: { flex: 1, borderRadius: 18, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16 },
  bannerIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  quick: { flexDirection: 'row', justifyContent: 'space-between' },
  qa: { flex: 1, alignItems: 'center', gap: 6 },
  qaIcon: { width: 56, height: 56, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  empty: { borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  notice: { borderRadius: 20, padding: 14, flexDirection: 'row', gap: 12 },
  noticeIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
