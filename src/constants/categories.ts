/**
 * How each category looks (icon + candy colour). Keys are the language-agnostic
 * category keys stored in SQLite; anything unknown (user-created) uses "other".
 */
import type { IconName } from '@/components/Icon';
import type { Category, TxType } from '@/db/types';
import { categoryColors, type CategoryColorKey } from '@/theme/tokens';

import { labelFor } from './labels';

interface Visual {
  icon: IconName;
  color: CategoryColorKey;
}

const VISUALS: Record<string, Visual> = {
  cat_food: { icon: 'food', color: 'food' },
  cat_shopping: { icon: 'shopping', color: 'shopping' },
  cat_transport: { icon: 'transport', color: 'transport' },
  cat_bills: { icon: 'bills', color: 'bills' },
  cat_entertainment: { icon: 'fun', color: 'fun' },
  cat_health: { icon: 'health', color: 'health' },
  cat_home: { icon: 'home', color: 'home' },
  cat_groceries: { icon: 'groceries', color: 'groceries' },
  cat_other: { icon: 'more', color: 'other' },
  cat_salary: { icon: 'salary', color: 'salary' },
  cat_freelance: { icon: 'freelance', color: 'freelance' },
  cat_business: { icon: 'business', color: 'business' },
  cat_gift: { icon: 'gift', color: 'gift' },
  cat_interest: { icon: 'interest', color: 'interest' },
  cat_refund: { icon: 'refund', color: 'refund' },
  cat_rent_in: { icon: 'rentIn', color: 'rentIn' },
};

const FALLBACK: Visual = { icon: 'more', color: 'other' };

/** The 7 tiles shown before "More" in the Add grid (design order). */
export const GRID_KEYS: Record<TxType, string[]> = {
  expense: ['cat_food', 'cat_shopping', 'cat_transport', 'cat_bills', 'cat_entertainment', 'cat_health', 'cat_home'],
  income: ['cat_salary', 'cat_freelance', 'cat_business', 'cat_gift', 'cat_interest', 'cat_refund', 'cat_rent_in'],
};

export function categoryVisual(cat: Pick<Category, 'key'> | null | undefined) {
  const v = (cat && VISUALS[cat.key]) || FALLBACK;
  return { icon: v.icon, ...categoryColors[v.color] };
}

export function categoryLabel(cat: Pick<Category, 'key' | 'name'> | null | undefined): string {
  return cat ? labelFor(cat.key, cat.name) : labelFor('cat_other');
}
