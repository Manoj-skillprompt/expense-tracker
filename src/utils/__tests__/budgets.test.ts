import type { Budget } from '@/db/types';
import { alertLevel, parseAlertState, pendingAlerts, summarizeBudgets } from '@/utils/budgets';

const b = (categoryId: string | null, limitPaisa: number): Budget => ({
  id: categoryId ? `bud_${categoryId}` : 'bud_overall',
  month: '*',
  categoryId,
  limitPaisa,
});

describe('summarizeBudgets', () => {
  const spend = [
    { categoryId: 'cat_food', totalPaisa: 950 },
    { categoryId: 'cat_bills', totalPaisa: 300 },
    { categoryId: null, totalPaisa: 100 },
  ];

  it('sums category budgets when there is no overall budget, sorted by ratio', () => {
    const s = summarizeBudgets([b('cat_bills', 1000), b('cat_food', 1000)], spend);
    expect(s.rows.map((r) => r.budget.categoryId)).toEqual(['cat_food', 'cat_bills']);
    expect(s).toMatchObject({ totalLimit: 2000, totalSpent: 1250, hasOverall: false });
  });

  it('uses the overall budget against all spending', () => {
    const s = summarizeBudgets([b(null, 5000), b('cat_food', 1000)], spend);
    expect(s).toMatchObject({ totalLimit: 5000, totalSpent: 1350, hasOverall: true });
    expect(s.rows).toHaveLength(1);
  });
});

describe('budget alerts', () => {
  it('levels', () => {
    expect(alertLevel(0.89)).toBeNull();
    expect(alertLevel(0.9)).toBe(90);
    expect(alertLevel(1.2)).toBe(100);
  });

  it('notifies once per level per cycle, and again in a new cycle', () => {
    let state = parseAlertState(null);
    let r = pendingAlerts([{ id: 'a', ratio: 0.92 }], state, 'c1');
    expect(r.alerts).toEqual([{ id: 'a', level: 90 }]);
    state = r.next;
    expect(pendingAlerts([{ id: 'a', ratio: 0.95 }], state, 'c1').alerts).toEqual([]);
    r = pendingAlerts([{ id: 'a', ratio: 1.01 }], state, 'c1');
    expect(r.alerts).toEqual([{ id: 'a', level: 100 }]);
    expect(pendingAlerts([{ id: 'a', ratio: 1.01 }], r.next, 'c1').alerts).toEqual([]);
    expect(pendingAlerts([{ id: 'a', ratio: 1.01 }], r.next, 'c2').alerts).toEqual([{ id: 'a', level: 100 }]);
  });

  it('survives garbage state', () => {
    expect(parseAlertState('{oops')).toEqual({ cycle: '', sent: {} });
  });
});
