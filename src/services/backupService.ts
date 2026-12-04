/**
 * Manual backup / restore / CSV export. Everything stays on the device until the
 * user shares the file wherever they like — no cloud account involved.
 *
 * Pure format logic (validation, CSV escaping) lives in src/utils/backupFormat.ts
 * and src/utils/exportData.ts so it can be unit-tested without native modules.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getSchemaVersion } from '@/db/migrations';
import { seedRows } from '@/db/seed';
import { accountRepo } from '@/db/repositories/accountRepo';
import { budgetId, budgetRepo } from '@/db/repositories/budgetRepo';
import { categoryRepo } from '@/db/repositories/categoryRepo';
import { keywordRepo } from '@/db/repositories/keywordRepo';
import { ledgerRepo } from '@/db/repositories/ledgerRepo';
import { settingsRepo } from '@/db/repositories/settingsRepo';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import { backupFileName, buildBackup, parseBackupText, type BackupFile, type ValidationResult } from '@/utils/backupFormat';
import { buildCsv, exportFileName } from '@/utils/exportData';

import { DEVICE_ONLY_SETTING_KEYS } from './backupKeys';

export type RestoreMode = 'merge' | 'replace';

export interface RestoreResult {
  mode: RestoreMode;
  transactionsAdded: number;
  transactionsSkipped: number;
}

export class NothingToExportError extends Error {}
export class SharingUnavailableError extends Error {}

async function shareFile(name: string, content: string, mimeType: string, UTI: string, dialogTitle: string) {
  if (!(await Sharing.isAvailableAsync())) throw new SharingUnavailableError('Sharing is not available on this device');
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, UTI, dialogTitle });
}

/**
 * Reads every table from ONE snapshot. withExclusiveTransactionAsync runs on its own
 * connection, so (WAL) it sees only committed data: no half-saved entry between two
 * reads (which would make the file fail validation), and never the middle of a
 * restore running on the app's connection.
 */
export async function collectBackup(db: SQLiteDatabase): Promise<BackupFile> {
  const read = async (c: SQLiteDatabase) => {
    const settings = await settingsRepo.all(c);
    const ledgers = await ledgerRepo.list(c);
    const accounts = await accountRepo.list(c);
    const categories = await categoryRepo.list(c);
    const transactions = await transactionRepo.list(c);
    const keywordMappings = await keywordRepo.list(c);
    const budgets = await budgetRepo.list(c);
    const schemaVersion = await getSchemaVersion(c);
    for (const k of DEVICE_ONLY_SETTING_KEYS) delete settings[k];
    return buildBackup({ settings, ledgers, accounts, categories, transactions, keywordMappings, budgets }, schemaVersion);
  };
  if (Platform.OS === 'web') return read(db); // exclusive transactions aren't supported on web
  let backup: BackupFile | undefined;
  await db.withExclusiveTransactionAsync(async (txn) => {
    backup = await read(txn);
  });
  return backup!;
}

/** Write expense-backup-YYYY-MM-DD.json and open the share sheet. */
export async function exportBackup(db: SQLiteDatabase, dialogTitle: string): Promise<void> {
  const backup = await collectBackup(db);
  await shareFile(backupFileName(), JSON.stringify(backup, null, 2), 'application/json', 'public.json', dialogTitle);
}

/** UTF-8 (with BOM) CSV of every transaction, newest first. */
export async function exportCsv(db: SQLiteDatabase, dialogTitle: string): Promise<void> {
  const [txs, accounts, categories, ledgers] = await Promise.all([
    transactionRepo.list(db),
    accountRepo.list(db),
    categoryRepo.list(db),
    ledgerRepo.list(db),
  ]);
  if (txs.length === 0) throw new NothingToExportError('No transactions to export');
  const csv = buildCsv(txs, {
    accountById: new Map(accounts.map((a) => [a.id, a])),
    categoryById: new Map(categories.map((c) => [c.id, c])),
    ledgerById: new Map(ledgers.map((l) => [l.id, l])),
  });
  await shareFile(exportFileName('csv'), csv, 'text/csv', 'public.comma-separated-values-text', dialogTitle);
}

/** Let the user pick a .json backup and validate it. null = user cancelled. Never touches SQLite. */
export async function pickBackupFile(): Promise<ValidationResult | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const text = await new File(res.assets[0].uri).text();
  return parseBackupText(text);
}

type RefTable = 'ledgers' | 'accounts' | 'categories';

/**
 * Insert reference rows that are missing and return backupId → localId.
 * A row whose id is new but whose `key` already exists (e.g. a seed row on another
 * install) is mapped onto the existing row instead of colliding with UNIQUE(key).
 */
async function mergeRefs<T extends { id: string; key: string }>(
  db: SQLiteDatabase,
  table: RefTable,
  rows: T[],
  insert: (row: T) => Promise<unknown>,
): Promise<Map<string, string>> {
  const idMap = new Map<string, string>();
  for (const r of rows) {
    // Table name is one of three constants above.
    const byId = await db.getFirstAsync<{ id: string }>(`SELECT id FROM ${table} WHERE id = ?`, r.id);
    if (byId) {
      idMap.set(r.id, byId.id);
      continue;
    }
    const byKey = await db.getFirstAsync<{ id: string }>(`SELECT id FROM ${table} WHERE key = ?`, r.key);
    if (byKey) {
      idMap.set(r.id, byKey.id);
      continue;
    }
    await insert(r);
    idMap.set(r.id, r.id);
  }
  return idMap;
}

/** Keep exactly one default row (the oldest existing default wins on merge). */
async function normaliseDefault(db: SQLiteDatabase, table: 'ledgers' | 'accounts') {
  const keep = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM ${table} ORDER BY is_default DESC, rowid ASC LIMIT 1`,
  );
  if (keep) await db.runAsync(`UPDATE ${table} SET is_default = CASE WHEN id = ? THEN 1 ELSE 0 END`, keep.id);
}

/**
 * Restore a VALIDATED backup inside one SQLite transaction: any failure rolls
 * everything back, so the current data is never left half-replaced.
 * - merge:   insert records whose id is missing (ON CONFLICT(id) DO NOTHING); nothing is deleted
 *            and current settings / learned keywords win.
 * - replace: wipe all user tables, then load the backup.
 */
export async function restoreBackup(db: SQLiteDatabase, backup: BackupFile, mode: RestoreMode): Promise<RestoreResult> {
  let added = 0;
  await db.withTransactionAsync(async () => {
    if (mode === 'replace') {
      // Children first so foreign keys never dangle mid-way.
      await db.execAsync(`
        DELETE FROM transactions;
        DELETE FROM budgets;
        DELETE FROM keyword_mappings;
        DELETE FROM categories;
        DELETE FROM accounts;
        DELETE FROM ledgers;
      `);
      // Keep this device's backup / Drive state; everything else comes from the backup.
      await db.runAsync(
        `DELETE FROM app_settings WHERE key NOT IN (${DEVICE_ONLY_SETTING_KEYS.map(() => '?').join(', ')})`,
        [...DEVICE_ONLY_SETTING_KEYS],
      );
    }

    const ledgerMap = await mergeRefs(db, 'ledgers', backup.ledgers, (l) =>
      db.runAsync('INSERT INTO ledgers (id, key, name, is_default) VALUES (?, ?, ?, ?)', l.id, l.key, l.name, l.isDefault ? 1 : 0),
    );
    const accountMap = await mergeRefs(db, 'accounts', backup.accounts, (a) =>
      db.runAsync(
        'INSERT INTO accounts (id, key, name, initial_balance_paisa, is_default) VALUES (?, ?, ?, ?, ?)',
        a.id, a.key, a.name, a.initialBalancePaisa, a.isDefault ? 1 : 0,
      ),
    );
    const categoryMap = await mergeRefs(db, 'categories', backup.categories, (c) =>
      db.runAsync(
        'INSERT INTO categories (id, key, name, icon, type, default_nature) VALUES (?, ?, ?, ?, ?, ?)',
        c.id, c.key, c.name, c.icon, c.type, c.defaultNature,
      ),
    );
    await normaliseDefault(db, 'ledgers');
    await normaliseDefault(db, 'accounts');

    const defaultLedger = await db.getFirstAsync<{ id: string }>(
      'SELECT id FROM ledgers ORDER BY is_default DESC, rowid ASC LIMIT 1',
    );
    const mapRef = (m: Map<string, string>, id: string | null) => (id === null ? null : (m.get(id) ?? null));

    // ON CONFLICT(id) DO NOTHING skips only records that already exist. (Unlike
    // INSERT OR IGNORE, it does NOT swallow CHECK / NOT NULL errors, so a bad row
    // aborts the whole restore and rolls back instead of being silently dropped.)
    const insertTx = await db.prepareAsync(
      `INSERT INTO transactions
         (id, amount_paisa, type, category_id, account_id, note, date_iso, created_at, ledger_id, spending_nature, source, transcript)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO NOTHING`,
    );
    try {
      for (const tx of backup.transactions) {
        const res = await insertTx.executeAsync(
          tx.id, tx.amountPaisa, tx.type,
          mapRef(categoryMap, tx.categoryId), mapRef(accountMap, tx.accountId),
          tx.note, tx.dateIso, tx.createdAt,
          mapRef(ledgerMap, tx.ledgerId) ?? defaultLedger?.id ?? null,
          tx.spendingNature,
          tx.source,
          tx.transcript,
        );
        added += res.changes;
      }
    } finally {
      await insertTx.finalizeAsync();
    }

    for (const b of backup.budgets) {
      // Re-derive the id from the LOCAL category: a category matched by key can have a different
      // id here, and budgetRepo only ever finds a budget by budgetId(categoryId).
      // Merge keeps the limits set on this phone.
      const categoryId = mapRef(categoryMap, b.categoryId);
      await db.runAsync(
        `INSERT INTO budgets (id, month, category_id, limit_paisa) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
        budgetId(categoryId), b.month, categoryId, b.limitPaisa,
      );
    }
    for (const k of backup.keywordMappings) {
      await db.runAsync(
        'INSERT INTO keyword_mappings (keyword, category_id, usage_count) VALUES (?, ?, ?) ON CONFLICT(keyword) DO NOTHING',
        k.keyword, mapRef(categoryMap, k.categoryId), k.usageCount,
      );
    }
    for (const [key, value] of Object.entries(backup.settings)) {
      if (DEVICE_ONLY_SETTING_KEYS.includes(key)) continue;
      await db.runAsync('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING', key, value);
    }
    if (mode === 'replace') {
      // An older backup may predate built-in categories / keywords added since (seed_version is
      // kept on this phone, so launch won't re-seed). Last, so the backup's own rows win.
      await seedRows(db);
      await normaliseDefault(db, 'ledgers');
      await normaliseDefault(db, 'accounts');
    }
  });

  return { mode, transactionsAdded: added, transactionsSkipped: backup.transactions.length - added };
}
