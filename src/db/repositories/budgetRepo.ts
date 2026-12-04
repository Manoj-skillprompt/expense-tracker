import type { SQLiteDatabase } from 'expo-sqlite';

import type { Budget } from '../types';

interface BudgetRow {
  id: string;
  month: string;
  category_id: string | null;
  limit_paisa: number;
}

const map = (r: BudgetRow): Budget => ({ id: r.id, month: r.month, categoryId: r.category_id, limitPaisa: r.limit_paisa });

/** One recurring budget per category (+ one overall), so the id is derived from the category. */
export const budgetId = (categoryId: string | null) => (categoryId ? `bud_${categoryId}` : 'bud_overall');

export const budgetRepo = {
  async list(db: SQLiteDatabase): Promise<Budget[]> {
    const rows = await db.getAllAsync<BudgetRow>("SELECT * FROM budgets WHERE month = '*' ORDER BY rowid ASC");
    return rows.map(map);
  },

  async upsert(db: SQLiteDatabase, categoryId: string | null, limitPaisa: number): Promise<void> {
    if (!Number.isSafeInteger(limitPaisa) || limitPaisa <= 0) throw new Error('Budget must be more than Rs 0');
    await db.runAsync(
      `INSERT INTO budgets (id, month, category_id, limit_paisa) VALUES (?, '*', ?, ?)
       ON CONFLICT(id) DO UPDATE SET limit_paisa = excluded.limit_paisa`,
      budgetId(categoryId), categoryId, limitPaisa,
    );
  },

  async remove(db: SQLiteDatabase, categoryId: string | null): Promise<void> {
    await db.runAsync('DELETE FROM budgets WHERE id = ?', budgetId(categoryId));
  },
};
