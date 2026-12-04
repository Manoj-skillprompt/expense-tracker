import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Category, SpendingNature, TxType } from '../types';

interface CategoryRow {
  id: string;
  key: string;
  name: string;
  icon: string;
  type: TxType;
  default_nature: SpendingNature | null;
}

const map = (r: CategoryRow): Category => ({
  id: r.id,
  key: r.key,
  name: r.name,
  icon: r.icon,
  type: r.type,
  defaultNature: r.default_nature ?? 'need',
});

export const categoryRepo = {
  async list(db: SQLiteDatabase): Promise<Category[]> {
    const rows = await db.getAllAsync<CategoryRow>('SELECT * FROM categories ORDER BY rowid ASC');
    return rows.map(map);
  },

  async getByKey(db: SQLiteDatabase, key: string): Promise<Category | null> {
    const row = await db.getFirstAsync<CategoryRow>('SELECT * FROM categories WHERE key = ?', key);
    return row ? map(row) : null;
  },

  /** Default Must / Need / Want for new entries in this category. */
  async setNature(db: SQLiteDatabase, id: string, nature: SpendingNature): Promise<void> {
    await db.runAsync('UPDATE categories SET default_nature = ? WHERE id = ?', nature, id);
  },

  /** A user category; it shows with the neutral "Other" look. */
  async create(db: SQLiteDatabase, name: string, type: TxType, nature: SpendingNature = 'need'): Promise<Category> {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 30);
    if (!clean) throw new Error('Name is required');
    const id = `cat_${randomUUID()}`;
    await db.runAsync(
      'INSERT INTO categories (id, key, name, icon, type, default_nature) VALUES (?, ?, ?, ?, ?, ?)',
      id, id, clean, '', type, nature,
    );
    return { id, key: id, name: clean, icon: '', type, defaultNature: nature };
  },

  async rename(db: SQLiteDatabase, id: string, name: string): Promise<void> {
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 30);
    if (!clean) throw new Error('Name is required');
    await db.runAsync('UPDATE categories SET name = ? WHERE id = ?', clean, id);
  },
};
