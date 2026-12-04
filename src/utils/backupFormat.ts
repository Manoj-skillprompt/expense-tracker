/**
 * Portable JSON backup format — pure (no I/O) so it can be unit-tested.
 *
 * The file is human-readable and self-describing:
 *   { backupVersion, schemaVersion, exportedAt, settings, ledgers, accounts,
 *     categories, transactions, keywordMappings }
 * Amounts are integer paisa (Rs. 1 = 100), dates are ISO-8601 UTC.
 *
 * `backupVersion` is the FILE format version (bump only on breaking format changes);
 * `schemaVersion` records the SQLite user_version it was taken from, for diagnostics.
 */
import {
  SPENDING_NATURES,
  type Account,
  type Budget,
  type Category,
  type KeywordMapping,
  type Ledger,
  type EntrySource,
  type SpendingNature,
  type Transaction,
  type TxType,
} from '@/db/types';
import { toBS } from '@/utils/bsDate';

export const BACKUP_VERSION = 1;

export interface BackupFile {
  backupVersion: typeof BACKUP_VERSION;
  app: 'expense-tracker';
  schemaVersion: number;
  exportedAt: string;
  currency: 'NPR';
  amountUnit: 'paisa';
  settings: Record<string, string>;
  ledgers: Ledger[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  keywordMappings: KeywordMapping[];
  budgets: Budget[];
}

export interface BackupData {
  settings: Record<string, string>;
  ledgers: Ledger[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  keywordMappings: KeywordMapping[];
  budgets: Budget[];
}

export function buildBackup(data: BackupData, schemaVersion: number, now: Date = new Date()): BackupFile {
  return {
    backupVersion: BACKUP_VERSION,
    app: 'expense-tracker',
    schemaVersion,
    exportedAt: now.toISOString(),
    currency: 'NPR',
    amountUnit: 'paisa',
    ...data,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** expense-backup-2026-12-04.json (local date). */
export function backupFileName(now: Date = new Date()): string {
  return `expense-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

// ---------------------------------------------------------------------------
// Validation — runs BEFORE anything touches SQLite.
// ---------------------------------------------------------------------------

export type ValidationResult = { ok: true; backup: BackupFile } | { ok: false; error: string };

class BackupError extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function fail(path: string, msg: string): never {
  throw new BackupError(`${path}: ${msg}`);
}

function str(o: Obj, k: string, path: string): string {
  const v = o[k];
  if (typeof v !== 'string' || v.length === 0) fail(`${path}.${k}`, 'expected a non-empty string');
  return v;
}
function strOrNull(o: Obj, k: string, path: string): string | null {
  const v = o[k];
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string') fail(`${path}.${k}`, 'expected a string or null');
  return v;
}
function int(o: Obj, k: string, path: string, min: number): number {
  const v = o[k];
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min) fail(`${path}.${k}`, `expected an integer ≥ ${min}`);
  return v;
}
function bool(o: Obj, k: string, path: string): boolean {
  const v = o[k];
  if (typeof v !== 'boolean') fail(`${path}.${k}`, 'expected true or false');
  return v;
}
function oneOf<T extends string>(o: Obj, k: string, path: string, allowed: readonly T[], fallback?: T): T {
  const v = o[k];
  if ((v === undefined || v === null) && fallback !== undefined) return fallback;
  if (typeof v !== 'string' || !allowed.includes(v as T)) fail(`${path}.${k}`, `expected one of ${allowed.join(', ')}`);
  return v as T;
}
/** Any parseable date, normalised to the app's form (UTC "…Z"): SQLite compares these as strings. */
function isoDate(o: Obj, k: string, path: string): string {
  const v = str(o, k, path);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) fail(`${path}.${k}`, 'expected an ISO date');
  return d.toISOString();
}
/** A transaction date the B.S. calendar can show (about A.D. 1943–2033); outside it toBS() throws. */
function bsDate(o: Obj, k: string, path: string): string {
  const v = isoDate(o, k, path);
  try {
    toBS(v);
  } catch {
    fail(`${path}.${k}`, 'date is outside the supported range (about 1943–2033)');
  }
  return v;
}

function list<T>(root: Obj, key: string, item: (o: Obj, path: string) => T, id: (t: T) => string): T[] {
  const arr = root[key];
  if (!Array.isArray(arr)) fail(key, 'expected a list');
  const seen = new Set<string>();
  return arr.map((raw, i) => {
    const path = `${key}[${i}]`;
    if (!isObj(raw)) fail(path, 'expected an object');
    const parsed = item(raw, path);
    const k = id(parsed);
    if (seen.has(k)) fail(path, `duplicate id "${k}"`);
    seen.add(k);
    return parsed;
  });
}

const TX_TYPES: readonly TxType[] = ['expense', 'income'];

/** Parse + fully validate an untrusted backup. Returns a clean copy with only known fields. */
export function validateBackup(raw: unknown): ValidationResult {
  try {
    if (!isObj(raw)) fail('backup', 'expected a JSON object');
    const version = raw.backupVersion;
    if (typeof version !== 'number') fail('backupVersion', 'missing — this is not an Expense Tracker backup');
    if (version > BACKUP_VERSION) fail('backupVersion', `${version} is from a newer app version; please update the app`);
    if (version !== BACKUP_VERSION) fail('backupVersion', `unsupported version ${version}`);
    const schemaVersion = int(raw, 'schemaVersion', 'backup', 1);
    const exportedAt = isoDate(raw, 'exportedAt', 'backup');

    if (!isObj(raw.settings)) fail('settings', 'expected an object');
    const settings: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw.settings)) {
      if (typeof v !== 'string') fail(`settings.${k}`, 'expected a string');
      settings[k] = v;
    }

    const ledgers = list(
      raw,
      'ledgers',
      (o, p): Ledger => ({ id: str(o, 'id', p), key: strOrNull(o, 'key', p) ?? str(o, 'id', p), name: str(o, 'name', p), isDefault: bool(o, 'isDefault', p) }),
      (l) => l.id,
    );
    const accounts = list(
      raw,
      'accounts',
      (o, p): Account => ({
        id: str(o, 'id', p),
        key: strOrNull(o, 'key', p) ?? str(o, 'id', p),
        name: str(o, 'name', p),
        initialBalancePaisa: typeof o.initialBalancePaisa === 'number' ? int(o, 'initialBalancePaisa', p, Number.MIN_SAFE_INTEGER) : 0,
        isDefault: bool(o, 'isDefault', p),
      }),
      (a) => a.id,
    );
    const categories = list(
      raw,
      'categories',
      (o, p): Category => ({
        id: str(o, 'id', p),
        key: strOrNull(o, 'key', p) ?? str(o, 'id', p),
        name: str(o, 'name', p),
        icon: strOrNull(o, 'icon', p) ?? '',
        type: oneOf(o, 'type', p, TX_TYPES),
        defaultNature: oneOf<SpendingNature>(o, 'defaultNature', p, SPENDING_NATURES, 'need'),
      }),
      (c) => c.id,
    );

    // A replace restore wipes these tables first; an empty list would leave the app unusable.
    if (ledgers.length === 0) fail('ledgers', 'must contain at least one ledger');
    if (accounts.length === 0) fail('accounts', 'must contain at least one account');
    if (categories.length === 0) fail('categories', 'must contain at least one category');

    const ledgerIds = new Set(ledgers.map((l) => l.id));
    const accountIds = new Set(accounts.map((a) => a.id));
    const categoryIds = new Set(categories.map((c) => c.id));
    const ref = <T extends string | null>(value: T, ids: Set<string>, path: string): T => {
      if (value !== null && !ids.has(value)) fail(path, `refers to "${value}", which is not in this backup`);
      return value;
    };

    const transactions = list(
      raw,
      'transactions',
      (o, p): Transaction => ({
        id: str(o, 'id', p),
        amountPaisa: int(o, 'amountPaisa', p, 1),
        type: oneOf(o, 'type', p, TX_TYPES),
        categoryId: ref(strOrNull(o, 'categoryId', p), categoryIds, `${p}.categoryId`),
        accountId: ref(strOrNull(o, 'accountId', p), accountIds, `${p}.accountId`),
        note: strOrNull(o, 'note', p),
        dateIso: bsDate(o, 'dateIso', p),
        createdAt: isoDate(o, 'createdAt', p),
        ledgerId: ref(strOrNull(o, 'ledgerId', p), ledgerIds, `${p}.ledgerId`),
        spendingNature: oneOf<SpendingNature>(o, 'spendingNature', p, SPENDING_NATURES, 'need'),
        source: oneOf<EntrySource>(o, 'source', p, ['voice', 'manual'], 'manual'),
        transcript: strOrNull(o, 'transcript', p),
      }),
      (t) => t.id,
    );
    const keywordMappings = list(
      raw,
      'keywordMappings',
      (o, p): KeywordMapping => ({
        keyword: str(o, 'keyword', p),
        categoryId: ref(str(o, 'categoryId', p), categoryIds, `${p}.categoryId`),
        usageCount: int(o, 'usageCount', p, 0),
      }),
      (k) => k.keyword,
    );

    // Added after backupVersion 1 shipped: optional, so older files stay valid.
    const budgets =
      raw.budgets === undefined
        ? []
        : list(
            raw,
            'budgets',
            (o, p): Budget => ({
              id: str(o, 'id', p),
              month: strOrNull(o, 'month', p) ?? '*',
              categoryId: ref(strOrNull(o, 'categoryId', p), categoryIds, `${p}.categoryId`),
              limitPaisa: int(o, 'limitPaisa', p, 1),
            }),
            (b) => b.id,
          );

    return {
      ok: true,
      backup: buildBackup(
        { settings, ledgers, accounts, categories, transactions, keywordMappings, budgets },
        schemaVersion,
        new Date(exportedAt),
      ),
    };
  } catch (e) {
    if (e instanceof BackupError) return { ok: false, error: e.message };
    throw e;
  }
}

/** JSON text → validated backup. Never throws for bad input. */
export function parseBackupText(text: string): ValidationResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return { ok: false, error: 'The file is not valid JSON' };
  }
  return validateBackup(raw);
}

/** "142 transactions, 2 ledgers, 3 accounts, 9 categories" */
export function describeBackup(b: BackupFile): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return [
    n(b.transactions.length, 'transaction', 'transactions'),
    n(b.ledgers.length, 'ledger', 'ledgers'),
    n(b.accounts.length, 'account', 'accounts'),
    n(b.categories.length, 'category', 'categories'),
  ].join(', ');
}
