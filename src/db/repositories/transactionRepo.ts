import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  SPENDING_NATURES,
  type EntrySource,
  type NewTransaction,
  type SpendingNature,
  type Transaction,
  type TransactionFilter,
  type TxType,
} from '../types';

interface TransactionRow {
  id: string;
  amount_paisa: number;
  type: TxType;
  category_id: string | null;
  account_id: string | null;
  note: string | null;
  date_iso: string;
  created_at: string;
  ledger_id: string | null;
  spending_nature: SpendingNature | null;
  source: EntrySource | null;
  transcript: string | null;
}

const map = (r: TransactionRow): Transaction => ({
  id: r.id,
  amountPaisa: r.amount_paisa,
  type: r.type,
  categoryId: r.category_id,
  accountId: r.account_id,
  note: r.note,
  dateIso: r.date_iso,
  createdAt: r.created_at,
  ledgerId: r.ledger_id,
  spendingNature: r.spending_nature ?? 'need',
  source: r.source === 'voice' ? 'voice' : 'manual',
  transcript: r.transcript ?? null,
});

function assertValid(tx: NewTransaction) {
  if (!Number.isSafeInteger(tx.amountPaisa) || tx.amountPaisa <= 0) {
    throw new Error('amountPaisa must be a positive integer');
  }
  if (!SPENDING_NATURES.includes(tx.spendingNature)) {
    throw new Error('spendingNature must be must, need or want');
  }
}

/** Escape LIKE wildcards so a search for "50%" matches literally. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function buildWhere(f: TransactionFilter): { sql: string; params: (string | number)[] } {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (f.categoryId) {
    clauses.push('t.category_id = ?');
    params.push(f.categoryId);
  }
  if (f.accountId) {
    clauses.push('t.account_id = ?');
    params.push(f.accountId);
  }
  if (f.ledgerId) {
    clauses.push('t.ledger_id = ?');
    params.push(f.ledgerId);
  }
  if (f.type) {
    clauses.push('t.type = ?');
    params.push(f.type);
  }
  if (f.source) {
    clauses.push('t.source = ?');
    params.push(f.source);
  }
  if (f.spendingNature) {
    // Nature only means something for expenses.
    clauses.push("t.type = 'expense' AND t.spending_nature = ?");
    params.push(f.spendingNature);
  }
  const term = f.search?.trim();
  if (term) {
    const p = likePattern(term);
    clauses.push("(t.note LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\' OR a.name LIKE ? ESCAPE '\\')");
    params.push(p, p, p);
  }
  if (f.fromIso) {
    clauses.push('t.date_iso >= ?');
    params.push(f.fromIso);
  }
  if (f.toIso) {
    clauses.push('t.date_iso < ?');
    params.push(f.toIso);
  }
  if (f.after) {
    // Row-value comparison matches ORDER BY date_iso DESC, created_at DESC, id DESC.
    clauses.push('(t.date_iso, t.created_at, t.id) < (?, ?, ?)');
    params.push(f.after.dateIso, f.after.createdAt, f.after.id);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

const FROM_JOINED = `
  FROM transactions t
  LEFT JOIN categories c ON c.id = t.category_id
  LEFT JOIN accounts a ON a.id = t.account_id`;

export const transactionRepo = {
  async create(db: SQLiteDatabase, tx: NewTransaction): Promise<Transaction> {
    assertValid(tx);
    const row: Transaction = {
      ...tx,
      source: tx.source ?? 'manual',
      transcript: tx.transcript ?? null,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    await db.runAsync(
      `INSERT INTO transactions (id, amount_paisa, type, category_id, account_id, note, date_iso, created_at, ledger_id, spending_nature, source, transcript)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id, row.amountPaisa, row.type, row.categoryId, row.accountId, row.note, row.dateIso, row.createdAt,
      row.ledgerId, row.spendingNature, row.source, row.transcript,
    );
    return row;
  },

  /** Put back a deleted row exactly as it was (same id and created_at) — used by Undo. */
  async restore(db: SQLiteDatabase, tx: Transaction): Promise<void> {
    assertValid(tx);
    await db.runAsync(
      `INSERT INTO transactions (id, amount_paisa, type, category_id, account_id, note, date_iso, created_at, ledger_id, spending_nature, source, transcript)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
      tx.id, tx.amountPaisa, tx.type, tx.categoryId, tx.accountId, tx.note, tx.dateIso, tx.createdAt,
      tx.ledgerId, tx.spendingNature, tx.source, tx.transcript,
    );
  },

  async update(db: SQLiteDatabase, id: string, tx: NewTransaction): Promise<void> {
    assertValid(tx);
    await db.runAsync(
      `UPDATE transactions
       SET amount_paisa = ?, type = ?, category_id = ?, account_id = ?, note = ?, date_iso = ?,
           ledger_id = ?, spending_nature = ?
       WHERE id = ?`,
      tx.amountPaisa, tx.type, tx.categoryId, tx.accountId, tx.note, tx.dateIso, tx.ledgerId, tx.spendingNature, id,
    );
  },

  async remove(db: SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync('DELETE FROM transactions WHERE id = ?', id);
  },

  async getById(db: SQLiteDatabase, id: string): Promise<Transaction | null> {
    const row = await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', id);
    return row ? map(row) : null;
  },

  /** Copy a transaction, dated now. */
  async duplicate(db: SQLiteDatabase, id: string): Promise<Transaction | null> {
    const src = await this.getById(db, id);
    if (!src) return null;
    return this.create(db, {
      amountPaisa: src.amountPaisa,
      type: src.type,
      categoryId: src.categoryId,
      accountId: src.accountId,
      note: src.note,
      dateIso: new Date().toISOString(),
      ledgerId: src.ledgerId,
      spendingNature: src.spendingNature,
      source: 'manual',
    });
  },

  /** Newest first. */
  async list(db: SQLiteDatabase, filter: TransactionFilter = {}): Promise<Transaction[]> {
    const { sql, params } = buildWhere(filter);
    const limit = filter.limit ? ` LIMIT ${Math.max(1, Math.floor(filter.limit))}` : '';
    const rows = await db.getAllAsync<TransactionRow>(
      `SELECT t.* ${FROM_JOINED} ${sql} ORDER BY t.date_iso DESC, t.created_at DESC, t.id DESC${limit}`,
      params,
    );
    return rows.map(map);
  },

  /** Count + totals for a filter, computed in SQLite (no need to load every row). */
  async summary(
    db: SQLiteDatabase,
    filter: TransactionFilter = {},
  ): Promise<{ count: number; expensePaisa: number; incomePaisa: number }> {
    const { sql, params } = buildWhere({ ...filter, after: undefined, limit: undefined });
    const row = await db.getFirstAsync<{ n: number; expense: number | null; income: number | null }>(
      `SELECT COUNT(*) AS n,
         SUM(CASE WHEN t.type = 'expense' THEN t.amount_paisa ELSE 0 END) AS expense,
         SUM(CASE WHEN t.type = 'income' THEN t.amount_paisa ELSE 0 END) AS income
       ${FROM_JOINED} ${sql}`,
      params,
    );
    return { count: row?.n ?? 0, expensePaisa: row?.expense ?? 0, incomePaisa: row?.income ?? 0 };
  },

  /** Expense totals per category in [fromIso, toIso), largest first. */
  async spendByCategory(
    db: SQLiteDatabase,
    fromIso: string,
    toIso: string,
    ledgerId?: string | null,
  ): Promise<{ categoryId: string | null; totalPaisa: number }[]> {
    const { sql, params } = buildWhere({ fromIso, toIso, ledgerId, type: 'expense' });
    const rows = await db.getAllAsync<{ category_id: string | null; total: number }>(
      `SELECT t.category_id, SUM(t.amount_paisa) AS total FROM transactions t ${sql}
       GROUP BY t.category_id ORDER BY total DESC`,
      params,
    );
    return rows.map((r) => ({ categoryId: r.category_id, totalPaisa: r.total }));
  },

  /** Raw expense rows (date + amount) in a short range, for per-day charts. */
  async expenseDays(
    db: SQLiteDatabase,
    fromIso: string,
    toIso: string,
    ledgerId?: string | null,
  ): Promise<{ dateIso: string; amountPaisa: number }[]> {
    const { sql, params } = buildWhere({ fromIso, toIso, ledgerId, type: 'expense' });
    const rows = await db.getAllAsync<{ date_iso: string; amount_paisa: number }>(
      `SELECT t.date_iso, t.amount_paisa FROM transactions t ${sql}`,
      params,
    );
    return rows.map((r) => ({ dateIso: r.date_iso, amountPaisa: r.amount_paisa }));
  },

  /** Profile stats: entry count, voice share, and every distinct local day with an entry (newest first). */
  async stats(db: SQLiteDatabase): Promise<{ count: number; voiceCount: number; dates: string[] }> {
    const row = await db.getFirstAsync<{ n: number; v: number | null }>(
      "SELECT COUNT(*) AS n, SUM(CASE WHEN source = 'voice' THEN 1 ELSE 0 END) AS v FROM transactions",
    );
    // Recent 400 dates are plenty for a streak; local-day bucketing happens in JS.
    const dates = await db.getAllAsync<{ date_iso: string }>(
      'SELECT date_iso FROM transactions ORDER BY date_iso DESC LIMIT 400',
    );
    return { count: row?.n ?? 0, voiceCount: row?.v ?? 0, dates: dates.map((d) => d.date_iso) };
  },

  /** Expense/income totals in [fromIso, toIso), optionally for one ledger. */
  async totalsInRange(
    db: SQLiteDatabase,
    fromIso: string,
    toIso: string,
    ledgerId?: string | null,
  ): Promise<{ expensePaisa: number; incomePaisa: number }> {
    const { sql, params } = buildWhere({ fromIso, toIso, ledgerId });
    const row = await db.getFirstAsync<{ expense: number | null; income: number | null }>(
      `SELECT
         SUM(CASE WHEN t.type = 'expense' THEN t.amount_paisa ELSE 0 END) AS expense,
         SUM(CASE WHEN t.type = 'income' THEN t.amount_paisa ELSE 0 END) AS income
       FROM transactions t ${sql}`,
      params,
    );
    return { expensePaisa: row?.expense ?? 0, incomePaisa: row?.income ?? 0 };
  },

  /** Expense split by Must / Need / Want in [fromIso, toIso). */
  async natureTotals(
    db: SQLiteDatabase,
    fromIso: string,
    toIso: string,
    ledgerId?: string | null,
  ): Promise<Record<SpendingNature, number>> {
    const { sql, params } = buildWhere({ fromIso, toIso, ledgerId });
    const rows = await db.getAllAsync<{ nature: SpendingNature | null; total: number }>(
      `SELECT t.spending_nature AS nature, SUM(t.amount_paisa) AS total
       FROM transactions t ${sql} ${sql ? 'AND' : 'WHERE'} t.type = 'expense'
       GROUP BY t.spending_nature`,
      params,
    );
    const out: Record<SpendingNature, number> = { must: 0, need: 0, want: 0 };
    for (const r of rows) out[r.nature ?? 'need'] += r.total ?? 0;
    return out;
  },
};
