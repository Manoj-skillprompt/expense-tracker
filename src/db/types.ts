/** Domain types returned by the repository layer (camelCase, UI-facing). */

export type TxType = 'expense' | 'income';

/** How avoidable an expense is. Drives the Must / Need / Want insight. */
export type SpendingNature = 'must' | 'need' | 'want';
export const SPENDING_NATURES: readonly SpendingNature[] = ['must', 'need', 'want'];

export type EntrySource = 'voice' | 'manual';

export interface Budget {
  id: string;
  /** '*' = applies to every cycle */
  month: string;
  /** null = overall budget */
  categoryId: string | null;
  limitPaisa: number;
}

export interface Ledger {
  id: string;
  key: string;
  name: string;
  isDefault: boolean;
}

export interface Account {
  id: string;
  key: string;
  name: string;
  initialBalancePaisa: number;
  isDefault: boolean;
}

export interface Category {
  id: string;
  key: string;
  name: string;
  icon: string;
  type: TxType;
  defaultNature: SpendingNature;
}

export interface Transaction {
  id: string;
  amountPaisa: number;
  type: TxType;
  categoryId: string | null;
  accountId: string | null;
  note: string | null;
  dateIso: string;
  createdAt: string;
  ledgerId: string | null;
  spendingNature: SpendingNature;
  source: EntrySource;
  /** What the user said, for voice entries. */
  transcript: string | null;
}

export interface KeywordMapping {
  keyword: string;
  categoryId: string;
  usageCount: number;
}

export interface NewTransaction {
  amountPaisa: number;
  type: TxType;
  categoryId: string | null;
  accountId: string | null;
  note: string | null;
  dateIso: string;
  ledgerId: string | null;
  spendingNature: SpendingNature;
  source?: EntrySource;
  transcript?: string | null;
}

export interface TransactionFilter {
  categoryId?: string | null;
  accountId?: string | null;
  /** null/undefined = all ledgers */
  ledgerId?: string | null;
  spendingNature?: SpendingNature | null;
  type?: TxType | null;
  source?: EntrySource | null;
  /** Case-insensitive match on note, category name or account name. */
  search?: string;
  fromIso?: string;
  toIso?: string;
  limit?: number;
  /** Keyset cursor: only rows that sort AFTER this one (newest-first order). */
  after?: Pick<Transaction, 'dateIso' | 'createdAt' | 'id'>;
}
