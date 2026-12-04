import type { Transaction } from '@/db/types';
import {
  BACKUP_VERSION,
  backupFileName,
  buildBackup,
  describeBackup,
  parseBackupText,
  validateBackup,
  type BackupData,
} from '@/utils/backupFormat';

const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: 't1',
  amountPaisa: 25000,
  type: 'expense',
  categoryId: 'cat_food',
  accountId: 'acc_cash',
  note: 'momo',
  dateIso: '2026-11-27T08:00:00.000Z',
  createdAt: '2026-11-27T08:00:01.000Z',
  ledgerId: 'ldg_personal',
  spendingNature: 'need',
  source: 'manual',
  transcript: null,
  ...over,
});

const data = (): BackupData => ({
  settings: { calendar_mode: 'BS', cycle_start_day: '15' },
  ledgers: [
    { id: 'ldg_personal', key: 'ldg_personal', name: 'Personal', isDefault: true },
    { id: 'ldg_work', key: 'ldg_work', name: 'Work / Business', isDefault: false },
  ],
  accounts: [{ id: 'acc_cash', key: 'acc_cash', name: 'Cash', initialBalancePaisa: 500000, isDefault: true }],
  categories: [{ id: 'cat_food', key: 'cat_food', name: 'Food', icon: '🍛', type: 'expense', defaultNature: 'need' }],
  transactions: [tx(), tx({ id: 't2', ledgerId: 'ldg_work', spendingNature: 'want', note: null })],
  keywordMappings: [{ keyword: 'momo', categoryId: 'cat_food', usageCount: 3 }],
  budgets: [{ id: 'bud_cat_food', month: '*', categoryId: 'cat_food', limitPaisa: 1200000 }],
});

const NOW = new Date('2026-12-04T03:00:00.000Z');
const valid = () => JSON.parse(JSON.stringify(buildBackup(data(), 2, NOW)));

const errorOf = (raw: unknown) => {
  const r = validateBackup(raw);
  if (r.ok) throw new Error('expected validation to fail');
  return r.error;
};

describe('buildBackup / round trip', () => {
  it('produces a versioned, self-describing file', () => {
    const b = buildBackup(data(), 2, NOW);
    expect(b).toMatchObject({ backupVersion: BACKUP_VERSION, schemaVersion: 2, exportedAt: NOW.toISOString(), currency: 'NPR' });
  });

  it('survives JSON serialisation unchanged', () => {
    const b = buildBackup(data(), 2, NOW);
    const r = parseBackupText(JSON.stringify(b, null, 2));
    expect(r).toEqual({ ok: true, backup: b });
  });

  it('accepts a leading BOM', () => {
    expect(parseBackupText('﻿' + JSON.stringify(valid())).ok).toBe(true);
  });

  it('names the file expense-backup-YYYY-MM-DD.json', () => {
    expect(backupFileName(new Date(2026, 11, 4, 23, 59))).toBe('expense-backup-2026-12-04.json');
  });

  it('summarises counts', () => {
    expect(describeBackup(buildBackup(data(), 2, NOW))).toBe('2 transactions, 2 ledgers, 1 account, 1 category');
  });
});

describe('validateBackup rejects bad files before touching SQLite', () => {
  it('rejects non-JSON and non-objects', () => {
    expect(parseBackupText('not json')).toEqual({ ok: false, error: 'The file is not valid JSON' });
    expect(errorOf([])).toMatch(/expected a JSON object/);
    expect(errorOf(null)).toMatch(/expected a JSON object/);
  });

  it('rejects files without / with an unknown backupVersion', () => {
    const b = valid();
    delete b.backupVersion;
    expect(errorOf(b)).toMatch(/not an Expense Tracker backup/);
    expect(errorOf({ ...valid(), backupVersion: 2 })).toMatch(/newer app version/);
    expect(errorOf({ ...valid(), backupVersion: 0 })).toMatch(/unsupported version 0/);
    expect(errorOf({ ...valid(), backupVersion: '1' })).toMatch(/backupVersion/);
  });

  it('rejects missing sections', () => {
    const b = valid();
    delete b.transactions;
    expect(errorOf(b)).toBe('transactions: expected a list');
    expect(errorOf({ ...valid(), settings: [] })).toBe('settings: expected an object');
    expect(errorOf({ ...valid(), settings: { cycle_start_day: 15 } })).toBe('settings.cycle_start_day: expected a string');
  });

  it('pinpoints invalid transaction fields', () => {
    const bad = (over: Record<string, unknown>) => {
      const b = valid();
      b.transactions[1] = { ...b.transactions[1], ...over };
      return errorOf(b);
    };
    expect(bad({ amountPaisa: 0 })).toBe('transactions[1].amountPaisa: expected an integer ≥ 1');
    expect(bad({ amountPaisa: 12.5 })).toBe('transactions[1].amountPaisa: expected an integer ≥ 1');
    expect(bad({ amountPaisa: '100' })).toBe('transactions[1].amountPaisa: expected an integer ≥ 1');
    expect(bad({ type: 'transfer' })).toBe('transactions[1].type: expected one of expense, income');
    expect(bad({ spendingNature: 'luxury' })).toBe('transactions[1].spendingNature: expected one of must, need, want');
    expect(bad({ dateIso: 'yesterday' })).toBe('transactions[1].dateIso: expected an ISO date');
    expect(bad({ id: '' })).toBe('transactions[1].id: expected a non-empty string');
    expect(bad({ note: 42 })).toBe('transactions[1].note: expected a string or null');
  });

  it('rejects duplicate ids', () => {
    const b = valid();
    b.transactions[1].id = 't1';
    expect(errorOf(b)).toBe('transactions[1]: duplicate id "t1"');
  });

  it('rejects dangling references', () => {
    const b = valid();
    b.transactions[0].categoryId = 'cat_ghost';
    expect(errorOf(b)).toBe('transactions[0].categoryId: refers to "cat_ghost", which is not in this backup');
    const k = valid();
    k.keywordMappings[0].categoryId = 'nope';
    expect(errorOf(k)).toMatch(/keywordMappings\[0\]\.categoryId: refers to "nope"/);
    const l = valid();
    l.transactions[1].ledgerId = 'ldg_gone';
    expect(errorOf(l)).toMatch(/transactions\[1\]\.ledgerId/);
  });

  it('rejects empty ledgers / accounts / categories (replace restore would leave the app unusable)', () => {
    expect(errorOf({ ...valid(), ledgers: [], transactions: [] })).toMatch(/^ledgers: must contain at least one ledger/);
    expect(errorOf({ ...valid(), accounts: [], transactions: [] })).toMatch(/^accounts: must contain at least one account/);
    expect(
      errorOf({ ...valid(), categories: [], transactions: [], keywordMappings: [], budgets: [] }),
    ).toMatch(/^categories: must contain at least one category/);
  });

  it('rejects keyword mappings without a category', () => {
    const b = valid();
    b.keywordMappings[0].categoryId = null;
    expect(errorOf(b)).toMatch(/^keywordMappings\[0\]\.categoryId: expected a non-empty string/);
  });

  it('normalises other date spellings to the stored UTC form', () => {
    const b = valid();
    b.transactions[0].dateIso = '2026-11-27T10:00+05:45';
    b.transactions[0].createdAt = '2026-11-27';
    const r = validateBackup(b);
    if (!r.ok) throw new Error(r.error);
    expect(r.backup.transactions[0].dateIso).toBe('2026-11-27T04:15:00.000Z');
    expect(r.backup.transactions[0].createdAt).toBe('2026-11-27T00:00:00.000Z');
  });

  it('rejects transaction dates the B.S. calendar cannot show', () => {
    for (const dateIso of ['1900-01-01T00:00:00.000Z', '2040-01-01T00:00:00.000Z']) {
      const b = valid();
      b.transactions[0].dateIso = dateIso;
      expect(errorOf(b)).toMatch(/^transactions\[0\]\.dateIso: date is outside the supported range/);
    }
  });

  it('rejects bad reference rows', () => {
    const b = valid();
    b.categories[0].type = 'other';
    expect(errorOf(b)).toBe('categories[0].type: expected one of expense, income');
    const l = valid();
    l.ledgers[0].isDefault = 1;
    expect(errorOf(l)).toBe('ledgers[0].isDefault: expected true or false');
  });
});

describe('validateBackup is tolerant where it is safe', () => {
  it('defaults missing nature fields to need and drops unknown fields', () => {
    const b = valid();
    delete b.transactions[0].spendingNature;
    delete b.categories[0].defaultNature;
    b.transactions[0].extra = 'ignored';
    const r = validateBackup(b);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.backup.transactions[0].spendingNature).toBe('need');
    expect(r.backup.categories[0].defaultNature).toBe('need');
    expect(r.backup.transactions[0]).not.toHaveProperty('extra');
  });

  it('allows null category/account/ledger and an empty backup', () => {
    const b = valid();
    Object.assign(b.transactions[0], { categoryId: null, accountId: null, ledgerId: null });
    expect(validateBackup(b).ok).toBe(true);
    expect(validateBackup({ ...valid(), transactions: [], keywordMappings: [] }).ok).toBe(true);
  });
});

describe('backup additions after v1', () => {
  it('accepts files without budgets/source (older backups)', () => {
    const b = valid();
    delete b.budgets;
    delete b.transactions[0].source;
    const r = validateBackup(b);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.backup.budgets).toEqual([]);
    expect(r.backup.transactions[0].source).toBe('manual');
  });

  it('validates budgets', () => {
    const b = valid();
    b.budgets[0].limitPaisa = 0;
    expect(errorOf(b)).toBe('budgets[0].limitPaisa: expected an integer ≥ 1');
    const c = valid();
    c.budgets[0].categoryId = 'cat_ghost';
    expect(errorOf(c)).toMatch(/budgets\[0\]\.categoryId: refers to "cat_ghost"/);
  });
});
