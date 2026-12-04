import { SEED_ACCOUNTS, SEED_CATEGORIES, SEED_KEYWORDS } from '@/db/seed';
import type { Account, Category, KeywordMapping } from '@/db/types';
import { buildParserContext } from '@/utils/expenseParser';

import { convertNumbers, wordsToNumber } from '../numbers';
import { parseUtterance } from '../parse';

// Friday, 27 Nov 2026 14:30 local
const NOW = new Date(2026, 10, 27, 14, 30, 0);

const accounts: Account[] = SEED_ACCOUNTS.map((a) => ({ id: a.key, key: a.key, name: a.name, initialBalancePaisa: 0, isDefault: a.isDefault }));
const categories: Category[] = SEED_CATEGORIES.map(({ nature, ...c }) => ({ id: c.key, ...c, defaultNature: nature }));
const keywords: KeywordMapping[] = Object.entries(SEED_KEYWORDS).map(([keyword, categoryId]) => ({ keyword, categoryId, usageCount: 1 }));
const ctx = buildParserContext({ accounts, categories, keywords, now: () => NOW });
const parse = (s: string) => parseUtterance(s, ctx);

const sameDay = (iso: string, daysAgo: number) => {
  const d = new Date(iso);
  const e = new Date(NOW);
  e.setDate(e.getDate() - daysAgo);
  return d.getFullYear() === e.getFullYear() && d.getMonth() === e.getMonth() && d.getDate() === e.getDate();
};

describe('parseUtterance — BUILD_SPEC examples', () => {
  it('"Spent four fifty on momo at Thamel"', () => {
    const r = parse('Spent four fifty on momo at Thamel');
    expect(r).toMatchObject({ amountPaisa: 45000, type: 'expense', categoryId: 'cat_food', note: 'Momo at Thamel', confidence: 'high' });
    expect(r.spans.amount).toEqual([6, 16]); // "four fifty"
    expect(r.spans.category).toEqual([20, 24]); // "momo"
  });

  it('"Got salary 1,20,000"', () => {
    const r = parse('Got salary 1,20,000');
    expect(r).toMatchObject({ amountPaisa: 12000000, type: 'income', categoryId: 'cat_salary', confidence: 'high' });
  });

  it('"Paid electricity bill 1,800 yesterday"', () => {
    const r = parse('Paid electricity bill 1,800 yesterday');
    expect(r).toMatchObject({ amountPaisa: 180000, type: 'expense', categoryId: 'cat_bills', dayOffset: 1, note: 'Electricity bill' });
    expect(sameDay(r.dateIso, 1)).toBe(true);
  });

  it('"Movie with friends 900 last night"', () => {
    const r = parse('Movie with friends 900 last night');
    expect(r).toMatchObject({ amountPaisa: 90000, categoryId: 'cat_entertainment', note: 'Movie with friends', dayOffset: 1 });
    expect(sameDay(r.dateIso, 1)).toBe(true);
    expect(new Date(r.dateIso).getHours()).toBe(21);
  });

  it('"Bus fare 30"', () => {
    expect(parse('Bus fare 30')).toMatchObject({ amountPaisa: 3000, categoryId: 'cat_transport', type: 'expense', note: 'Bus fare' });
  });
});

describe('parseUtterance — more', () => {
  it('confidence: medium without a category, low without an amount', () => {
    expect(parse('spent 500').confidence).toBe('medium');
    expect(parse('momo at Thamel').confidence).toBe('low');
  });

  it('"paid me" and refund are income; income never keeps an expense category', () => {
    const r = parse('client paid me 5000');
    expect(r.type).toBe('income');
    expect(r.categoryId).toBe('cat_freelance');
    const g = parse('got 500 from momo shop');
    expect(g.type).toBe('income');
    expect(categories.find((c) => c.id === g.categoryId)?.type).toBe('income');
    expect(parse('refund 1200').categoryId).toBe('cat_refund');
  });

  it('digit + scale and Devanagari digits', () => {
    expect(parse('1.5 lakh bonus').amountPaisa).toBe(15000000);
    expect(parse('rent 2 hajar').amountPaisa).toBe(200000);
    expect(parse('चिया ५०').amountPaisa).toBe(5000);
  });
});

describe('number words', () => {
  it.each([
    [['four', 'fifty'], 450],
    [['twelve', 'fifty'], 1250],
    [['twenty', 'five'], 25],
    [['four', 'fifty', 'five'], 455],
    [['one', 'hundred', 'and', 'twenty'], 120],
    [['twelve', 'hundred'], 1200],
    [['two', 'thousand', 'five', 'hundred'], 2500],
    [['two', 'lakh', 'fifty', 'thousand'], 250000],
    [['one', 'crore'], 10000000],
    [['dui', 'sau'], 200],
    [['ek', 'hajar'], 1000],
    [['a', 'hundred'], 100],
  ])('%j → %d', (words, n) => {
    expect(wordsToNumber(words)).toBe(n);
  });

  it('leaves number words alone when a digit amount exists', () => {
    expect(convertNumbers('one momo 250').map((t) => t.text)).toEqual(['one', 'momo', '250']);
  });

  it('does not treat a stray "a" or "char" as a number', () => {
    expect(convertNumbers('a coffee').map((t) => t.text)).toEqual(['a', 'coffee']);
    expect(convertNumbers('char momo').map((t) => t.text)).toEqual(['char', 'momo']);
  });
});

describe('review fixes', () => {
  const amount = (s: string) => parseUtterance(s, ctx).amountPaisa;

  it('keeps the amount when the recogniser adds a full stop', () => {
    expect(amount('Spent 250.')).toBe(25000);
    expect(amount('Momo 1,20,000.')).toBe(12000000);
  });

  it('adds a smaller remainder after a scale word', () => {
    expect(amount('spent 1 lakh 20,000 on momo')).toBe(12000000);
    expect(amount('spent 2 thousand 500 on momo')).toBe(250000);
    expect(amount('2 thousand and 500 momo')).toBe(250000);
    expect(amount('1 lakh twenty thousand momo')).toBe(12000000);
    // Not smaller than the scale → a separate number, the larger one stays the amount.
    expect(amount('2 thousand 5000 momo')).toBe(500000);
  });

  it('does not read "say" as a hundred unless a number comes first', () => {
    expect(amount("let's say momo fifty")).toBe(5000);
    expect(amount('dui say momo')).toBe(20000);
    expect(amount('5 say momo')).toBe(50000);
  });

  it('takes the price over a quantity and highlights it', () => {
    const r = parseUtterance('bought 2 momo for 300', ctx);
    expect(r.amountPaisa).toBe(30000);
    expect(r.spans.amount).toEqual([18, 21]);
  });
});
