/**
 * Natural-language expense parser. Pure TypeScript, no I/O, so it is unit
 * testable and fast enough to run on every keystroke.
 *
 *   "250 lunch cash yesterday" → Rs. 250 • Food • Cash • yesterday
 *   "1200 petrol bank"         → Rs. 1,200 • Transport • Bank • today
 *
 * Build the context once (when the entry screen opens) with
 * `buildParserContext`, then call `parseExpense` per keystroke.
 */
import type { Account, Category, KeywordMapping, TxType } from '@/db/types';

import { toPaisa } from './currency';

export interface ParserContext {
  now: () => Date;
  defaultAccountId: string | null;
  fallbackCategoryId: string | null;
  /** alias → accountId */
  accountAliases: Map<string, string>;
  /** keyword → { categoryId, usageCount } */
  keywords: Map<string, { categoryId: string; usageCount: number }>;
  categoryTypes: Map<string, TxType>;
}

export interface ParsedExpense {
  amountPaisa: number | null;
  /** Index of the amount among the whitespace-separated words of the input, if any. */
  amountIndex: number | null;
  type: TxType;
  categoryId: string | null;
  accountId: string | null;
  /** ISO-8601 UTC */
  dateIso: string;
  /** 0 = today, 1 = yesterday, … */
  dayOffset: number;
  note: string;
  /** keyword that decided the category, if any */
  matchedKeyword: string | null;
  /** best word to learn from if the user overrides the category */
  learnKeyword: string | null;
  matched: { amount: boolean; category: boolean; account: boolean; date: boolean };
}

/** Built-in aliases for seeded accounts (keys are language-agnostic). */
const ACCOUNT_KEY_ALIASES: Record<string, string[]> = {
  acc_cash: ['cash', 'nagad', 'nagadi'],
  acc_bank: ['bank', 'card', 'debit', 'credit', 'atm', 'mobilebanking'],
  acc_wallet: ['esewa', 'khalti', 'wallet', 'fonepay', 'imepay', 'qr'],
};

const FILLER = new Set([
  'rs', 'rs.', 'npr', 'rupees', 'rupee', 'paid', 'pay', 'spent', 'spend', 'for', 'on', 'at',
  'in', 'of', 'the', 'a', 'an', 'by', 'via', 'from', 'with', 'using', 'to', 'and', 'my',
]);

const INCOME_WORDS = new Set(['received', 'receive', 'got', 'earned', 'income', 'credited']);

const WEEKDAYS: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4, thur: 4, thurs: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

const RELATIVE_DAYS: Record<string, number> = {
  today: 0, aaja: 0, aja: 0, aaj: 0,
  yesterday: 1, hijo: 1, yday: 1,
  asti: 2,
};

const AMOUNT_RE = /^(?:rs\.?|npr)?((?:\d[\d,]*)?(?:\.\d+)?)(k)?$/i;

export function normalizeWord(w: string): string {
  return w.toLowerCase().replace(/^[^\p{L}\p{N}.]+|[^\p{L}\p{N}]+$/gu, '');
}

export function buildParserContext(input: {
  accounts: Account[];
  categories: Category[];
  keywords: KeywordMapping[];
  now?: () => Date;
}): ParserContext {
  const accountAliases = new Map<string, string>();
  for (const acc of input.accounts) {
    const aliases = [
      ...(ACCOUNT_KEY_ALIASES[acc.key] ?? []),
      ...acc.name.split(/[\s/,&-]+/).map(normalizeWord),
    ];
    for (const a of aliases) {
      if (a.length >= 2 && !accountAliases.has(a)) accountAliases.set(a, acc.id);
    }
  }

  const keywords = new Map<string, { categoryId: string; usageCount: number }>();
  for (const k of input.keywords) {
    keywords.set(k.keyword.toLowerCase(), { categoryId: k.categoryId, usageCount: k.usageCount });
  }

  const categoryTypes = new Map<string, TxType>();
  for (const c of input.categories) categoryTypes.set(c.id, c.type);

  const fallback =
    input.categories.find((c) => c.key === 'cat_other') ??
    input.categories.find((c) => c.type === 'expense') ??
    null;

  const defaultAccount = input.accounts.find((a) => a.isDefault) ?? input.accounts[0] ?? null;

  return {
    now: input.now ?? (() => new Date()),
    defaultAccountId: defaultAccount?.id ?? null,
    fallbackCategoryId: fallback?.id ?? null,
    accountAliases,
    keywords,
    categoryTypes,
  };
}

/** `now` shifted back by `days` calendar days, preserving time-of-day. */
export function dateFromOffset(now: Date, days: number): Date {
  const d = new Date(now.getTime());
  d.setDate(d.getDate() - days);
  return d;
}

function lookupKeyword(ctx: ParserContext, word: string) {
  const direct = ctx.keywords.get(word);
  if (direct) return { keyword: word, ...direct };
  // naive singularisation: "coffees" → "coffee", "groceries" stays as seeded
  if (word.length > 3 && word.endsWith('s')) {
    const singular = word.slice(0, -1);
    const hit = ctx.keywords.get(singular);
    if (hit) return { keyword: singular, ...hit };
  }
  return null;
}

export function parseExpense(text: string, ctx: ParserContext): ParsedExpense {
  const now = ctx.now();
  const raw = text.trim().split(/\s+/).filter(Boolean);
  const words = raw.map(normalizeWord);
  const used = new Array<boolean>(raw.length).fill(false);

  // 1. Amount (allowing "Rs.250", "1,200", "1.5k", a sentence-ending "250.").
  //    Several numbers ("bought 2 momo for 300"): one marked with Rs/NPR wins, else the largest,
  //    since a quantity is almost always smaller than the price.
  let amountPaisa: number | null = null;
  let amountIndex: number | null = null;
  let amountMarked = false;
  for (let i = 0; i < raw.length; i++) {
    // Trailing punctuation, then a trailing "." / "," that isn't a decimal ("250." → "250").
    const tok = raw[i].replace(/[^\p{L}\p{N}.,]+$/u, '').replace(/[.,]+$/, '');
    const m = AMOUNT_RE.exec(tok);
    if (!m || !m[1] || !/\d/.test(m[1])) continue;
    const p = toPaisa(m[1] + (m[2] ?? ''));
    if (p === null || p <= 0) continue;
    const prefixed = i > 0 && (words[i - 1] === 'rs' || words[i - 1] === 'rs.' || words[i - 1] === 'npr');
    const marked = /^(?:rs|npr)/i.test(tok) || prefixed;
    const better =
      amountPaisa === null || (marked && !amountMarked) || (marked === amountMarked && p > amountPaisa);
    if (better) {
      amountPaisa = p;
      amountIndex = i;
      amountMarked = marked;
    }
  }
  if (amountIndex !== null) {
    used[amountIndex] = true;
    // swallow a standalone currency prefix right before it ("Rs. 250")
    const prev = words[amountIndex - 1];
    if (prev === 'rs' || prev === 'rs.' || prev === 'npr') used[amountIndex - 1] = true;
  }

  // 2. Date
  let dayOffset = 0;
  let dateMatched = false;
  for (let i = 0; i < words.length && !dateMatched; i++) {
    if (used[i]) continue;
    const w = words[i];
    if (w === 'day' && words[i + 1] === 'before' && words[i + 2] === 'yesterday') {
      dayOffset = 2;
      used[i] = used[i + 1] = used[i + 2] = true;
      dateMatched = true;
    } else if (w in RELATIVE_DAYS) {
      dayOffset = RELATIVE_DAYS[w];
      used[i] = true;
      dateMatched = true;
    } else if (w in WEEKDAYS) {
      const target = WEEKDAYS[w];
      const isLast = i > 0 && words[i - 1] === 'last';
      let diff = (now.getDay() - target + 7) % 7;
      if (isLast && diff === 0) diff = 7;
      dayOffset = diff;
      used[i] = true;
      if (isLast) used[i - 1] = true;
      dateMatched = true;
    }
  }

  // 3. Account
  let accountId = ctx.defaultAccountId;
  let accountMatched = false;
  for (let i = 0; i < words.length; i++) {
    if (used[i]) continue;
    const hit = ctx.accountAliases.get(words[i]);
    if (hit) {
      accountId = hit;
      accountMatched = true;
      used[i] = true;
      break;
    }
  }

  // 4. Category — highest usage_count among remaining words.
  let best: { keyword: string; categoryId: string; usageCount: number } | null = null;
  let incomeHint = false;
  for (let i = 0; i < words.length; i++) {
    if (used[i]) continue;
    const w = words[i];
    if (INCOME_WORDS.has(w)) incomeHint = true;
    const hit = lookupKeyword(ctx, w);
    if (hit && (!best || hit.usageCount > best.usageCount)) best = hit;
  }
  const categoryId = best?.categoryId ?? ctx.fallbackCategoryId;
  const categoryType = categoryId ? ctx.categoryTypes.get(categoryId) : undefined;
  const type: TxType = categoryType === 'income' || incomeHint ? 'income' : 'expense';

  // 5. Note — leftover original words, trimmed of filler at the edges.
  const leftover: { raw: string; word: string }[] = [];
  for (let i = 0; i < raw.length; i++) if (!used[i]) leftover.push({ raw: raw[i], word: words[i] });
  while (leftover.length && FILLER.has(leftover[0].word)) leftover.shift();
  while (leftover.length && FILLER.has(leftover[leftover.length - 1].word)) leftover.pop();
  const note = leftover.map((l) => l.raw).join(' ');

  const learnKeyword =
    best?.keyword ??
    leftover.find((l) => /^\p{L}{2,}$/u.test(l.word) && !FILLER.has(l.word) && !INCOME_WORDS.has(l.word))
      ?.word ??
    null;

  return {
    amountPaisa,
    amountIndex,
    type,
    categoryId,
    accountId,
    dateIso: dateFromOffset(now, dayOffset).toISOString(),
    dayOffset,
    note,
    matchedKeyword: best?.keyword ?? null,
    learnKeyword,
    matched: {
      amount: amountPaisa !== null,
      category: best !== null,
      account: accountMatched,
      date: dateMatched,
    },
  };
}
