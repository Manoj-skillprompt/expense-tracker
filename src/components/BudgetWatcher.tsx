import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';

import { categoryLabel } from '@/constants/categories';
import { t } from '@/constants/labels';
import { settingsRepo } from '@/db/repositories/settingsRepo';
import { useBudgets } from '@/hooks/useBudgets';
import { useReferenceData } from '@/hooks/useReferenceData';
import { notifyNow } from '@/services/notifications';
import { parseAlertState, pendingAlerts } from '@/utils/budgets';
import { formatNPR } from '@/utils/currency';

export const BUDGET_ALERTS_KEY = 'budget_alerts_sent';

/** Invisible: sends a local notification when a budget reaches 90 % and 100 % (once each per cycle). */
export function BudgetWatcher() {
  const db = useSQLiteContext();
  const { summary, cycle } = useBudgets();
  const { categoryById } = useReferenceData();
  const busy = useRef(false);
  // Bumped when an update arrives while a check is running, so that update gets its own check after.
  const [rerun, setRerun] = useState(0);
  const missed = useRef(false);

  useEffect(() => {
    if (!summary) return;
    if (busy.current) {
      missed.current = true;
      return;
    }
    const items = summary.rows.map((r) => ({ id: r.budget.id, ratio: r.ratio }));
    if (summary.hasOverall && summary.totalLimit > 0) items.push({ id: 'bud_overall', ratio: summary.totalSpent / summary.totalLimit });
    if (items.length === 0) return;
    busy.current = true;
    (async () => {
      const state = parseAlertState(await settingsRepo.get(db, BUDGET_ALERTS_KEY));
      const { alerts, next } = pendingAlerts(items, state, cycle.startIso);
      if (alerts.length === 0 && state.cycle === cycle.startIso) return;
      await settingsRepo.set(db, BUDGET_ALERTS_KEY, JSON.stringify(next));
      for (const a of alerts) {
        const row = summary.rows.find((r) => r.budget.id === a.id);
        const name = row ? categoryLabel(categoryById.get(row.budget.categoryId ?? '')) : t('budget_overall');
        const limit = row ? row.limit : summary.totalLimit;
        const spent = row ? row.spent : summary.totalSpent;
        await notifyNow(
          a.level === 100 ? t('budget_alert_over_title') : t('budget_alert_near_title'),
          `${name}: ${formatNPR(spent)} of ${formatNPR(limit)} (${Math.round((spent / limit) * 100)}%)`,
        );
      }
    })()
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
        if (missed.current) {
          missed.current = false;
          setRerun((n) => n + 1);
        }
      });
  }, [summary, cycle.startIso, db, categoryById, rerun]);

  return null;
}
