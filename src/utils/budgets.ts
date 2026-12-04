/** Pure budget maths (no I/O) so it can be unit-tested. */
import type { Budget } from '@/db/types';

export interface BudgetRow {
  budget: Budget;
  spent: number;
  limit: number;
  ratio: number;
}

export interface BudgetSummary {
  rows: BudgetRow[];
  /** Overall budget if set, else the sum of the category limits. */
  totalLimit: number;
  /** Total expense in the cycle (overall budget) or in budgeted categories. */
  totalSpent: number;
  hasOverall: boolean;
}

export function summarizeBudgets(
  budgets: Budget[],
  spendByCategory: { categoryId: string | null; totalPaisa: number }[],
): BudgetSummary {
  const spend = new Map<string | null, number>();
  let allSpent = 0;
  for (const s of spendByCategory) {
    spend.set(s.categoryId, (spend.get(s.categoryId) ?? 0) + s.totalPaisa);
    allSpent += s.totalPaisa;
  }
  const overall = budgets.find((b) => b.categoryId === null);
  const rows = budgets
    .filter((b) => b.categoryId !== null)
    .map((b) => {
      const spent = spend.get(b.categoryId) ?? 0;
      return { budget: b, spent, limit: b.limitPaisa, ratio: spent / b.limitPaisa };
    })
    .sort((a, b) => b.ratio - a.ratio);
  if (overall) {
    return { rows, totalLimit: overall.limitPaisa, totalSpent: allSpent, hasOverall: true };
  }
  return {
    rows,
    totalLimit: rows.reduce((n, r) => n + r.limit, 0),
    totalSpent: rows.reduce((n, r) => n + r.spent, 0),
    hasOverall: false,
  };
}

export type AlertLevel = 90 | 100;

/** Which level a ratio has reached, if any. */
export function alertLevel(ratio: number): AlertLevel | null {
  if (ratio >= 1) return 100;
  if (ratio >= 0.9) return 90;
  return null;
}

/** Alerts already shown on this phone, per cycle: { cycle, sent: { budgetId: level } }. */
export interface AlertState {
  cycle: string;
  sent: Record<string, AlertLevel>;
}

export function parseAlertState(raw: string | null | undefined): AlertState {
  try {
    const v = raw ? (JSON.parse(raw) as AlertState) : null;
    if (v && typeof v.cycle === 'string' && v.sent && typeof v.sent === 'object') return v;
  } catch {
    // fall through
  }
  return { cycle: '', sent: {} };
}

/**
 * New alerts to show: each budget notifies at most once per level per cycle
 * (90 % then 100 %). Returns the alerts and the state to store.
 */
export function pendingAlerts(
  items: { id: string; ratio: number }[],
  state: AlertState,
  cycle: string,
): { alerts: { id: string; level: AlertLevel }[]; next: AlertState } {
  const sent = state.cycle === cycle ? { ...state.sent } : {};
  const alerts: { id: string; level: AlertLevel }[] = [];
  for (const it of items) {
    const level = alertLevel(it.ratio);
    if (level === null) continue;
    const prev = sent[it.id];
    if (prev === undefined || prev < level) {
      alerts.push({ id: it.id, level });
      sent[it.id] = level;
    }
  }
  return { alerts, next: { cycle, sent } };
}
