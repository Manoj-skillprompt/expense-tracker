import type { SQLiteDatabase } from 'expo-sqlite';

import { DEFAULT_LEDGER_ID, WORK_LEDGER_ID } from './migrations';
import type { SpendingNature, TxType } from './types';

/**
 * Seed rows use their language-agnostic key as the id, so they are stable
 * across installs (useful for a future sync engine). Display names live in
 * src/constants/labels.ts; `name` here is only an English fallback.
 */
/** Bump whenever the seed lists below change so existing installs pick up the additions. */
export const SEED_VERSION = 2;

export const SEED_LEDGERS: { id: string; name: string; isDefault: boolean }[] = [
  { id: DEFAULT_LEDGER_ID, name: 'Personal', isDefault: true },
  { id: WORK_LEDGER_ID, name: 'Work / Business', isDefault: false },
];

export const SEED_ACCOUNTS: { key: string; name: string; isDefault: boolean }[] = [
  { key: 'acc_cash', name: 'Cash', isDefault: true },
  { key: 'acc_bank', name: 'Bank', isDefault: false },
  { key: 'acc_wallet', name: 'eSewa / Khalti', isDefault: false },
];

export const SEED_CATEGORIES: { key: string; name: string; icon: string; type: TxType; nature: SpendingNature }[] = [
  { key: 'cat_food', name: 'Food', icon: '🍛', type: 'expense', nature: 'need' },
  { key: 'cat_transport', name: 'Transport', icon: '🚌', type: 'expense', nature: 'need' },
  { key: 'cat_groceries', name: 'Groceries', icon: '🛒', type: 'expense', nature: 'need' },
  { key: 'cat_bills', name: 'Bills', icon: '🧾', type: 'expense', nature: 'must' },
  { key: 'cat_shopping', name: 'Shopping', icon: '🛍️', type: 'expense', nature: 'want' },
  { key: 'cat_health', name: 'Health', icon: '💊', type: 'expense', nature: 'need' },
  { key: 'cat_entertainment', name: 'Entertainment', icon: '🎬', type: 'expense', nature: 'want' },
  { key: 'cat_salary', name: 'Salary', icon: '💰', type: 'income', nature: 'need' },
  { key: 'cat_other', name: 'Other', icon: '📦', type: 'expense', nature: 'need' },
  // v2 (Candy Pop design): Home + the income grid.
  { key: 'cat_home', name: 'Home', icon: '🏠', type: 'expense', nature: 'must' },
  { key: 'cat_freelance', name: 'Freelance', icon: '💻', type: 'income', nature: 'need' },
  { key: 'cat_business', name: 'Business', icon: '🏪', type: 'income', nature: 'need' },
  { key: 'cat_gift', name: 'Gift', icon: '🎁', type: 'income', nature: 'need' },
  { key: 'cat_interest', name: 'Interest', icon: '🏦', type: 'income', nature: 'need' },
  { key: 'cat_refund', name: 'Refund', icon: '↩️', type: 'income', nature: 'need' },
  { key: 'cat_rent_in', name: 'Rent in', icon: '🏘️', type: 'income', nature: 'need' },
];

/** keyword → category key */
export const SEED_KEYWORDS: Record<string, string> = {
  // Food
  lunch: 'cat_food', dinner: 'cat_food', breakfast: 'cat_food', snacks: 'cat_food',
  coffee: 'cat_food', tea: 'cat_food', chiya: 'cat_food', momo: 'cat_food',
  khaja: 'cat_food', restaurant: 'cat_food', food: 'cat_food', pizza: 'cat_food',
  // Transport
  petrol: 'cat_transport', fuel: 'cat_transport', bus: 'cat_transport', taxi: 'cat_transport',
  pathao: 'cat_transport', indrive: 'cat_transport', bike: 'cat_transport',
  parking: 'cat_transport', microbus: 'cat_transport', tempo: 'cat_transport',
  fare: 'cat_transport', uber: 'cat_transport', flight: 'cat_transport', ticket: 'cat_transport',
  // Groceries
  groceries: 'cat_groceries', grocery: 'cat_groceries', vegetables: 'cat_groceries',
  tarkari: 'cat_groceries', milk: 'cat_groceries', rice: 'cat_groceries',
  fruits: 'cat_groceries', eggs: 'cat_groceries', mart: 'cat_groceries',
  // Bills
  rent: 'cat_bills', internet: 'cat_bills', wifi: 'cat_bills', electricity: 'cat_bills',
  bijuli: 'cat_bills', water: 'cat_bills', recharge: 'cat_bills', topup: 'cat_bills',
  bill: 'cat_bills', gas: 'cat_bills',
  // Shopping
  clothes: 'cat_shopping', shoes: 'cat_shopping', daraz: 'cat_shopping', shopping: 'cat_shopping',
  // Health
  medicine: 'cat_health', pharmacy: 'cat_health', doctor: 'cat_health',
  hospital: 'cat_health', gym: 'cat_health',
  // Entertainment
  movie: 'cat_entertainment', netflix: 'cat_entertainment', games: 'cat_entertainment',
  party: 'cat_entertainment', game: 'cat_entertainment', trip: 'cat_entertainment',
  concert: 'cat_entertainment', friends: 'cat_entertainment',
  // Home
  furniture: 'cat_home', repair: 'cat_home', plumber: 'cat_home', cleaning: 'cat_home', home: 'cat_home',
  // Income
  salary: 'cat_salary', income: 'cat_salary', bonus: 'cat_salary', talab: 'cat_salary',
  freelance: 'cat_freelance', client: 'cat_freelance', upwork: 'cat_freelance',
  business: 'cat_business', sales: 'cat_business',
  gift: 'cat_gift', dashain: 'cat_gift',
  interest: 'cat_interest', byaj: 'cat_interest', dividend: 'cat_interest',
  refund: 'cat_refund', cashback: 'cat_refund',
  tenant: 'cat_rent_in',
};

/** Idempotent: safe to run on every launch. Never overwrites user changes. */
export async function seed(db: SQLiteDatabase): Promise<void> {
  await db.withTransactionAsync(() => seedRows(db));
}

/** The seed inserts without a transaction of its own, for callers already inside one (restore). */
export async function seedRows(db: SQLiteDatabase): Promise<void> {
  for (const l of SEED_LEDGERS) {
    await db.runAsync(
      'INSERT OR IGNORE INTO ledgers (id, key, name, is_default) VALUES (?, ?, ?, ?)',
      l.id, l.id, l.name, l.isDefault ? 1 : 0,
    );
  }
  for (const a of SEED_ACCOUNTS) {
    await db.runAsync(
      'INSERT OR IGNORE INTO accounts (id, key, name, initial_balance_paisa, is_default) VALUES (?, ?, ?, 0, ?)',
      a.key, a.key, a.name, a.isDefault ? 1 : 0,
    );
  }
  for (const c of SEED_CATEGORIES) {
    await db.runAsync(
      'INSERT OR IGNORE INTO categories (id, key, name, icon, type, default_nature) VALUES (?, ?, ?, ?, ?, ?)',
      c.key, c.key, c.name, c.icon, c.type, c.nature,
    );
  }
  for (const [keyword, categoryKey] of Object.entries(SEED_KEYWORDS)) {
    // By key, not id: after a restore the category with this key may have another id
    // (a plain VALUES insert would then break the foreign key and abort the transaction).
    await db.runAsync(
      `INSERT OR IGNORE INTO keyword_mappings (keyword, category_id, usage_count)
       SELECT ?, id, 1 FROM categories WHERE key = ?`,
      keyword, categoryKey,
    );
  }
}
