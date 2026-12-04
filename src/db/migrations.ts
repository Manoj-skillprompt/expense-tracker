import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Forward-only migrations, tracked with PRAGMA user_version.
 * To change the schema later, APPEND a new entry — never edit a shipped one.
 *
 * Rules (zero data loss):
 * - Never DROP or recreate a table that holds user data; only CREATE / ALTER ADD COLUMN / UPDATE.
 * - Every step must be idempotent (IF NOT EXISTS, INSERT OR IGNORE, column-exists checks),
 *   so a half-applied step on some odd device can safely run again.
 * - Each step runs in its own transaction together with its user_version bump.
 */
type Migration = string | ((db: SQLiteDatabase) => Promise<void>);

/** Ids of the ledgers created by migration v2 / the seed. */
export const DEFAULT_LEDGER_ID = 'ldg_personal';
export const WORK_LEDGER_ID = 'ldg_work';

async function hasColumn(db: SQLiteDatabase, table: string, column: string): Promise<boolean> {
  // Table names are trusted constants (PRAGMA can't be parameterised).
  const cols = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${table})`);
  return cols.some((c) => c.name === column);
}

async function addColumnIfMissing(db: SQLiteDatabase, table: string, column: string, definition: string) {
  if (!(await hasColumn(db, table, column))) {
    await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

const MIGRATIONS: readonly Migration[] = [
  // v1 — initial schema
  `
  CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY NOT NULL,
    key TEXT UNIQUE,
    name TEXT,
    initial_balance_paisa INTEGER DEFAULT 0,
    is_default INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY NOT NULL,
    key TEXT UNIQUE,
    name TEXT,
    icon TEXT,
    type TEXT CHECK(type IN ('expense', 'income'))
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY NOT NULL,
    amount_paisa INTEGER NOT NULL,
    type TEXT CHECK(type IN ('expense', 'income')) NOT NULL,
    category_id TEXT REFERENCES categories(id),
    account_id TEXT REFERENCES accounts(id),
    note TEXT,
    date_iso TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date_iso DESC);

  CREATE TABLE IF NOT EXISTS keyword_mappings (
    keyword TEXT PRIMARY KEY NOT NULL,
    category_id TEXT REFERENCES categories(id),
    usage_count INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT
  );
  `,

  // v2 — ledgers, Must/Need/Want, pay-cycle setting
  async (db) => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS ledgers (
        id TEXT PRIMARY KEY NOT NULL,
        key TEXT UNIQUE,
        name TEXT NOT NULL,
        is_default INTEGER DEFAULT 0
      );
      INSERT OR IGNORE INTO ledgers (id, key, name, is_default) VALUES ('${DEFAULT_LEDGER_ID}', '${DEFAULT_LEDGER_ID}', 'Personal', 1);
      INSERT OR IGNORE INTO ledgers (id, key, name, is_default) VALUES ('${WORK_LEDGER_ID}', '${WORK_LEDGER_ID}', 'Work / Business', 0);
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT
      );
      INSERT OR IGNORE INTO app_settings (key, value) VALUES ('cycle_start_day', '1');
    `);

    // Categories: default nature, mapped from the seed keys (and common names for custom rows).
    await addColumnIfMissing(
      db,
      'categories',
      'default_nature',
      "TEXT CHECK(default_nature IN ('must', 'need', 'want')) DEFAULT 'need'",
    );
    await db.execAsync(`
      UPDATE categories SET default_nature = 'need' WHERE default_nature IS NULL;
      UPDATE categories SET default_nature = 'must'
        WHERE key IN ('cat_bills', 'cat_rent')
           OR lower(name) LIKE '%rent%' OR lower(name) LIKE '%bill%' OR lower(name) LIKE '%emi%';
      UPDATE categories SET default_nature = 'want'
        WHERE key IN ('cat_shopping', 'cat_entertainment');
    `);

    // Transactions: ledger + nature, backfilled so every existing row stays visible.
    // (A REFERENCES column added by ALTER must default to NULL; the UPDATE fills it.)
    await addColumnIfMissing(db, 'transactions', 'ledger_id', 'TEXT REFERENCES ledgers(id)');
    await addColumnIfMissing(
      db,
      'transactions',
      'spending_nature',
      "TEXT CHECK(spending_nature IN ('must', 'need', 'want')) DEFAULT 'need'",
    );
    await db.execAsync(`
      UPDATE transactions
        SET ledger_id = (SELECT id FROM ledgers ORDER BY is_default DESC, rowid ASC LIMIT 1)
        WHERE ledger_id IS NULL;
      UPDATE transactions
        SET spending_nature = COALESCE(
          (SELECT c.default_nature FROM categories c WHERE c.id = transactions.category_id),
          'need')
        WHERE spending_nature IS NULL OR spending_nature = 'need';
      CREATE INDEX IF NOT EXISTS idx_transactions_ledger_date ON transactions(ledger_id, date_iso DESC);
    `);
  },

  // v3 — indexes for History filters (category / account) and stable keyset paging
  `
  CREATE INDEX IF NOT EXISTS idx_transactions_category_date ON transactions(category_id, date_iso DESC);
  CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions(account_id, date_iso DESC);
  CREATE INDEX IF NOT EXISTS idx_transactions_order ON transactions(date_iso DESC, created_at DESC, id DESC);
  `,

  // v4 — voice source + transcript, budgets (Design A)
  async (db) => {
    await addColumnIfMissing(
      db,
      'transactions',
      'source',
      "TEXT CHECK(source IN ('voice', 'manual')) DEFAULT 'manual'",
    );
    await addColumnIfMissing(db, 'transactions', 'transcript', 'TEXT');
    await db.execAsync(`
      UPDATE transactions SET source = 'manual' WHERE source IS NULL;
      CREATE TABLE IF NOT EXISTS budgets (
        id TEXT PRIMARY KEY NOT NULL,
        month TEXT NOT NULL DEFAULT '*',
        category_id TEXT REFERENCES categories(id),
        limit_paisa INTEGER NOT NULL CHECK(limit_paisa > 0)
      );
    `);
  },
];

export const LATEST_SCHEMA_VERSION = MIGRATIONS.length;

export async function migrate(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version >= LATEST_SCHEMA_VERSION) return;

  while (version < LATEST_SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    const next = version + 1;
    await db.withTransactionAsync(async () => {
      if (typeof step === 'string') await db.execAsync(step);
      else await step(db);
      // PRAGMA can't be parameterised; `next` is a trusted integer.
      await db.execAsync(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
}

export async function getSchemaVersion(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  return row?.user_version ?? 0;
}
