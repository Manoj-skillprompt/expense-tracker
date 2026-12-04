import { SEED_ACCOUNTS, SEED_CATEGORIES, SEED_KEYWORDS } from '@/db/seed';
import type { Account, Category, KeywordMapping } from '@/db/types';
import { buildParserContext, parseExpense } from '@/utils/expenseParser';

// Friday, 27 Nov 2026 14:30 local (Mangsir 12, 2083)
const NOW = new Date(2026, 10, 27, 14, 30, 0);

const accounts: Account[] = SEED_ACCOUNTS.map((a) => ({
  id: a.key,
  key: a.key,
  name: a.name,
  initialBalancePaisa: 0,
  isDefault: a.isDefault,
}));
const categories: Category[] = SEED_CATEGORIES.map(({ nature, ...c }) => ({ id: c.key, ...c, defaultNature: nature }));
const seedKeywords: KeywordMapping[] = Object.entries(SEED_KEYWORDS).map(([keyword, categoryId]) => ({
  keyword,
  categoryId,
  usageCount: 1,
}));

const ctx = buildParserContext({ accounts, categories, keywords: seedKeywords, now: () => NOW });
const parse = (s: string) => parseExpense(s, ctx);

const daysAgo = (n: number) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - n);
  return d.toISOString();
};

describe('parseExpense — realistic phrases', () => {
  it('"250 lunch cash yesterday"', () => {
    const r = parse('250 lunch cash yesterday');
    expect(r).toMatchObject({
      amountPaisa: 25000,
      categoryId: 'cat_food',
      accountId: 'acc_cash',
      type: 'expense',
      dayOffset: 1,
      note: 'lunch',
      matchedKeyword: 'lunch',
    });
    expect(r.dateIso).toBe(daysAgo(1));
  });

  it('"1200 petrol bank"', () => {
    expect(parse('1200 petrol bank')).toMatchObject({
      amountPaisa: 120000,
      categoryId: 'cat_transport',
      accountId: 'acc_bank',
      dayOffset: 0,
    });
  });

  it('"Rs. 99.50 coffee" → decimal + currency prefix', () => {
    expect(parse('Rs. 99.50 coffee')).toMatchObject({
      amountPaisa: 9950,
      categoryId: 'cat_food',
      accountId: 'acc_cash', // default
      note: 'coffee',
    });
  });

  it('"Rs250 tea" → glued prefix', () => {
    expect(parse('Rs250 tea').amountPaisa).toBe(25000);
  });

  it('"1.5k groceries esewa" → k suffix + wallet alias', () => {
    expect(parse('1.5k groceries esewa')).toMatchObject({
      amountPaisa: 150000,
      categoryId: 'cat_groceries',
      accountId: 'acc_wallet',
    });
  });

  it('"taxi 400 monday" → amount not first, weekday (Fri → Mon = 4 days ago)', () => {
    const r = parse('taxi 400 monday');
    expect(r).toMatchObject({ amountPaisa: 40000, categoryId: 'cat_transport', dayOffset: 4 });
    expect(r.dateIso).toBe(daysAgo(4));
  });

  it('"paid 15000 rent bank" → filler stripped from note', () => {
    expect(parse('paid 15000 rent bank')).toMatchObject({
      amountPaisa: 1500000,
      categoryId: 'cat_bills',
      accountId: 'acc_bank',
      note: 'rent',
    });
  });

  it('"salary 50000 bank" → income', () => {
    expect(parse('salary 50000 bank')).toMatchObject({
      amountPaisa: 5000000,
      categoryId: 'cat_salary',
      type: 'income',
      accountId: 'acc_bank',
    });
  });

  it('"received 2000 from dad khalti" → income hint without category keyword', () => {
    const r = parse('received 2000 from dad khalti');
    expect(r.type).toBe('income');
    expect(r.accountId).toBe('acc_wallet');
    expect(r.amountPaisa).toBe(200000);
  });

  it('"tea 30" → minimal', () => {
    expect(parse('tea 30')).toMatchObject({ amountPaisa: 3000, categoryId: 'cat_food' });
  });

  it('"180 sel roti khalti" → unknown words fall back to Other and become the learn keyword', () => {
    const r = parse('180 sel roti khalti');
    expect(r).toMatchObject({
      amountPaisa: 18000,
      categoryId: 'cat_other',
      accountId: 'acc_wallet',
      note: 'sel roti',
      matchedKeyword: null,
      learnKeyword: 'sel',
    });
    expect(r.matched.category).toBe(false);
  });

  it('"internet bill 1,500" → thousands separator', () => {
    expect(parse('internet bill 1,500')).toMatchObject({ amountPaisa: 150000, categoryId: 'cat_bills' });
  });

  it('"bus to office 50 day before yesterday"', () => {
    expect(parse('bus to office 50 day before yesterday')).toMatchObject({
      amountPaisa: 5000,
      categoryId: 'cat_transport',
      dayOffset: 2,
      note: 'bus to office',
    });
  });

  it('"2 coffees 300" → the price, not the quantity; plural keyword', () => {
    expect(parse('2 coffees 300')).toMatchObject({ amountPaisa: 30000, categoryId: 'cat_food' });
  });

  it('several numbers: Rs-marked wins, else the largest', () => {
    expect(parse('bought 2 momo for 300').amountPaisa).toBe(30000);
    expect(parse('500 for 2 people').amountPaisa).toBe(50000);
    expect(parse('table 12 momo Rs 8').amountPaisa).toBe(800);
    expect(parse('table 12 momo Rs.8').amountPaisa).toBe(800);
  });

  it('a sentence-ending full stop keeps the amount', () => {
    expect(parse('Spent 250.')).toMatchObject({ amountPaisa: 25000, note: '' });
    expect(parse('Momo 1,20,000.').amountPaisa).toBe(12000000);
    expect(parse('tea 12.50.').amountPaisa).toBe(1250);
  });

  it('"medicine 450 hijo" → Nepali relative day', () => {
    expect(parse('medicine 450 hijo')).toMatchObject({ categoryId: 'cat_health', dayOffset: 1 });
  });

  it('"movie 500 last friday" → last + same weekday = 7 days ago', () => {
    expect(parse('movie 500 last friday')).toMatchObject({ categoryId: 'cat_entertainment', dayOffset: 7 });
  });

  it('"friday" on a Friday means today', () => {
    expect(parse('lunch 200 friday').dayOffset).toBe(0);
  });
});

describe('parseExpense — edge cases', () => {
  it('empty string', () => {
    const r = parse('');
    expect(r).toMatchObject({
      amountPaisa: null,
      categoryId: 'cat_other',
      accountId: 'acc_cash',
      dayOffset: 0,
      note: '',
      learnKeyword: null,
    });
  });

  it('no amount', () => {
    const r = parse('lunch with friends');
    expect(r.amountPaisa).toBeNull();
    expect(r.categoryId).toBe('cat_food');
    expect(r.note).toBe('lunch with friends');
  });

  it('zero is not a valid amount', () => {
    expect(parse('0 lunch').amountPaisa).toBeNull();
  });
});

describe('parseExpense — learned keywords', () => {
  it('prefers the keyword with the highest usage_count', () => {
    const learned = buildParserContext({
      accounts,
      categories,
      keywords: [
        ...seedKeywords,
        { keyword: 'office', categoryId: 'cat_food', usageCount: 5 }, // user often logs "office" lunches
      ],
      now: () => NOW,
    });
    // "bus" (transport, 1) vs "office" (food, 5) → food wins
    const r = parseExpense('office bus 60', learned);
    expect(r.categoryId).toBe('cat_food');
    expect(r.matchedKeyword).toBe('office');
  });

  it('a re-mapped keyword overrides the seed', () => {
    const remapped = buildParserContext({
      accounts,
      categories,
      keywords: seedKeywords.map((k) =>
        k.keyword === 'momo' ? { ...k, categoryId: 'cat_entertainment', usageCount: 2 } : k,
      ),
      now: () => NOW,
    });
    expect(parseExpense('momo 180', remapped).categoryId).toBe('cat_entertainment');
  });
});

describe('performance', () => {
  it('parses in well under 5ms per call', () => {
    const N = 2000;
    const t0 = performance.now();
    for (let i = 0; i < N; i++) parse('250 lunch with friends via esewa yesterday');
    const perCall = (performance.now() - t0) / N;
    expect(perCall).toBeLessThan(5);
  });
});
