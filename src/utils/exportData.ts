/** Pure CSV builder for the Excel-ready export (file I/O lives in src/services/backupService.ts). */
import { labelFor, natureLabel, t } from '@/constants/labels';
import type { Account, Category, Ledger, Transaction } from '@/db/types';

import { formatAD, formatBS } from './bsDate';
import { paisaToInput } from './currency';

export interface ExportLookups {
  categoryById: Map<string, Category>;
  accountById: Map<string, Account>;
  ledgerById: Map<string, Ledger>;
}

export const CSV_HEADERS = [
  'Date (B.S.)',
  'Date (A.D.)',
  'Ledger',
  'Type',
  'Amount (NPR)',
  'Category',
  'Spending Nature',
  'Account',
  'Note',
] as const;

/** UTF-8 byte-order mark: makes Excel open Devanagari / emoji text correctly. */
export const UTF8_BOM = '﻿';

/** RFC 4180 escaping, plus a leading quote guard against spreadsheet formula injection. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s) && typeof value === 'string') s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function row(tx: Transaction, { categoryById, accountById, ledgerById }: ExportLookups): string[] {
  const cat = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
  const acc = tx.accountId ? accountById.get(tx.accountId) : undefined;
  const ledger = tx.ledgerId ? ledgerById.get(tx.ledgerId) : undefined;
  return [
    formatBS(tx.dateIso),
    formatAD(tx.dateIso),
    ledger?.name ?? '',
    tx.type === 'income' ? t('income') : t('expense'),
    paisaToInput(tx.amountPaisa),
    cat ? labelFor(cat.key, cat.name) : '',
    tx.type === 'expense' ? natureLabel(tx.spendingNature) : '',
    acc ? labelFor(acc.key, acc.name) : '',
    tx.note ?? '',
  ];
}

export function buildCsv(txs: Transaction[], lookups: ExportLookups): string {
  const lines = [CSV_HEADERS.map(csvCell).join(',')];
  for (const tx of txs) lines.push(row(tx, lookups).map(csvCell).join(','));
  return UTF8_BOM + lines.join('\r\n') + '\r\n';
}

export function exportFileName(ext: 'csv', now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `expenses-${stamp}.${ext}`;
}
