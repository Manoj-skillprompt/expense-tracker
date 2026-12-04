/** Saving entries from Add / Confirm / Voice quick-save, with keyword learning. */
import type { SQLiteDatabase } from 'expo-sqlite';

import { keywordRepo } from '@/db/repositories/keywordRepo';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import type { EntrySource, SpendingNature, Transaction, TxType } from '@/db/types';

export interface Draft {
  type: TxType;
  amountPaisa: number | null;
  categoryId: string | null;
  accountId: string | null;
  note: string;
  dateIso: string;
  ledgerId: string | null;
  nature: SpendingNature;
  source: EntrySource;
  transcript: string | null;
}

export interface LearnHint {
  /** Word the parser would learn from ("momo"). */
  keyword: string | null;
  /** Category the parser guessed. */
  parsedCategoryId: string | null;
}

/** Validates and saves; returns the new row and whether a keyword was learned. */
export async function saveDraft(
  db: SQLiteDatabase,
  draft: Draft,
  learn?: LearnHint,
): Promise<{ tx: Transaction; learned: boolean }> {
  if (draft.amountPaisa === null || draft.amountPaisa <= 0) throw new Error('amount');
  const tx = await transactionRepo.create(db, {
    amountPaisa: draft.amountPaisa,
    type: draft.type,
    categoryId: draft.categoryId,
    accountId: draft.accountId,
    note: draft.note.trim() || null,
    dateIso: draft.dateIso,
    ledgerId: draft.ledgerId,
    spendingNature: draft.nature,
    source: draft.source,
    transcript: draft.transcript,
  });
  const learned = await learnFrom(db, draft, learn);
  return { tx, learned };
}

/** Saves changes to an existing entry (source + transcript are kept as recorded). */
export async function updateDraft(db: SQLiteDatabase, id: string, draft: Draft, learn?: LearnHint): Promise<boolean> {
  if (draft.amountPaisa === null || draft.amountPaisa <= 0) throw new Error('amount');
  await transactionRepo.update(db, id, {
    amountPaisa: draft.amountPaisa,
    type: draft.type,
    categoryId: draft.categoryId,
    accountId: draft.accountId,
    note: draft.note.trim() || null,
    dateIso: draft.dateIso,
    ledgerId: draft.ledgerId,
    spendingNature: draft.nature,
  });
  return learnFrom(db, draft, learn);
}

/** The user corrected the guessed category → remember the word for next time. */
async function learnFrom(db: SQLiteDatabase, draft: Draft, learn?: LearnHint): Promise<boolean> {
  if (!learn?.keyword || !draft.categoryId || draft.categoryId === learn.parsedCategoryId) return false;
  await keywordRepo.upsert(db, learn.keyword, draft.categoryId);
  return true;
}
