import type { Account, Category, Ledger, Transaction } from '@/db/types';
import { buildCsv, CSV_HEADERS, csvCell, exportFileName, UTF8_BOM } from '@/utils/exportData';

const categoryById = new Map<string, Category>([
  ['cat_food', { id: 'cat_food', key: 'cat_food', name: 'Food', icon: '🍛', type: 'expense', defaultNature: 'need' }],
  ['cat_salary', { id: 'cat_salary', key: 'cat_salary', name: 'Salary', icon: '💰', type: 'income', defaultNature: 'need' }],
]);
const accountById = new Map<string, Account>([
  ['acc_cash', { id: 'acc_cash', key: 'acc_cash', name: 'Cash', initialBalancePaisa: 0, isDefault: true }],
]);
const ledgerById = new Map<string, Ledger>([
  ['ldg_work', { id: 'ldg_work', key: 'ldg_work', name: 'Work, "Main"', isDefault: false }],
]);
const lookups = { categoryById, accountById, ledgerById };

const tx: Transaction = {
  id: 'abc',
  amountPaisa: 125050,
  type: 'expense',
  categoryId: 'cat_food',
  accountId: 'acc_cash',
  note: 'lunch, "office"\nteam',
  dateIso: '2026-11-27T08:00:00.000Z',
  createdAt: '2026-11-27T08:00:01.000Z',
  ledgerId: 'ldg_work',
  spendingNature: 'want',
  source: 'manual',
  transcript: null,
};

describe('csvCell', () => {
  it('escapes commas, quotes and newlines (RFC 4180)', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(csvCell('a\r\nb')).toBe('"a\r\nb"');
  });

  it('keeps Unicode as-is', () => {
    expect(csvCell('खाना 🍛')).toBe('खाना 🍛');
  });

  it('guards against spreadsheet formula injection', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('+977')).toBe("'+977");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
  });

  it('handles empty and numeric values', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(-5)).toBe('-5');
  });
});

describe('buildCsv', () => {
  const csv = buildCsv([tx, { ...tx, id: 'inc', type: 'income', categoryId: 'cat_salary', note: null, ledgerId: null }], lookups);

  it('starts with a UTF-8 BOM and uses CRLF', () => {
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.endsWith('\r\n')).toBe(true);
  });

  it('has the Excel-friendly header', () => {
    const header = csv.slice(1).split('\r\n')[0];
    expect(header).toBe('Date (B.S.),Date (A.D.),Ledger,Type,Amount (NPR),Category,Spending Nature,Account,Note');
    expect(CSV_HEADERS).toHaveLength(9);
  });

  it('writes an escaped expense row', () => {
    const body = csv.slice(1).split('\r\n').slice(1).join('\r\n');
    expect(body.startsWith('"Mangsir 11, 2083","Nov 27, 2026","Work, ""Main""",Expense,1250.50,Food,Want,Cash,"lunch, ""office""\nteam"\r\n')).toBe(true);
  });

  it('leaves Spending Nature and missing refs blank for income', () => {
    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines[lines.length - 1]).toBe('"Mangsir 11, 2083","Nov 27, 2026",,Income,1250.50,Salary,,Cash,');
  });

  it('names the file by date', () => {
    expect(exportFileName('csv', new Date(2026, 11, 4, 9, 5))).toBe('expenses-2026-12-04.csv');
  });
});
