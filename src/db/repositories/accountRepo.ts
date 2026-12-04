import type { SQLiteDatabase } from 'expo-sqlite';

import type { Account } from '../types';

interface AccountRow {
  id: string;
  key: string;
  name: string;
  initial_balance_paisa: number;
  is_default: number;
}

const map = (r: AccountRow): Account => ({
  id: r.id,
  key: r.key,
  name: r.name,
  initialBalancePaisa: r.initial_balance_paisa ?? 0,
  isDefault: r.is_default === 1,
});

export const accountRepo = {
  async list(db: SQLiteDatabase): Promise<Account[]> {
    const rows = await db.getAllAsync<AccountRow>(
      'SELECT * FROM accounts ORDER BY is_default DESC, rowid ASC',
    );
    return rows.map(map);
  },

  async getDefault(db: SQLiteDatabase): Promise<Account | null> {
    const row = await db.getFirstAsync<AccountRow>(
      'SELECT * FROM accounts ORDER BY is_default DESC, rowid ASC LIMIT 1',
    );
    return row ? map(row) : null;
  },

  /** Total balance = Σ initial balances + Σ income − Σ expense (all accounts). */
  async totalBalancePaisa(db: SQLiteDatabase): Promise<number> {
    const row = await db.getFirstAsync<{ total: number | null }>(`
      SELECT
        (SELECT COALESCE(SUM(initial_balance_paisa), 0) FROM accounts)
        + (SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount_paisa ELSE -amount_paisa END), 0) FROM transactions)
        AS total
    `);
    return row?.total ?? 0;
  },
};
