import type { SQLiteDatabase } from 'expo-sqlite';

import type { KeywordMapping } from '../types';

interface KeywordRow {
  keyword: string;
  category_id: string;
  usage_count: number;
}

export function normalizeKeyword(word: string): string {
  return word.trim().toLowerCase();
}

export const keywordRepo = {
  async list(db: SQLiteDatabase): Promise<KeywordMapping[]> {
    const rows = await db.getAllAsync<KeywordRow>(
      'SELECT keyword, category_id, usage_count FROM keyword_mappings ORDER BY usage_count DESC',
    );
    return rows.map((r) => ({ keyword: r.keyword, categoryId: r.category_id, usageCount: r.usage_count }));
  },

  /**
   * Learn/reinforce a keyword → category mapping.
   * New keyword: inserted with usage_count 1. Existing: category is replaced
   * (the user's latest choice wins) and usage_count is bumped.
   */
  async upsert(db: SQLiteDatabase, keyword: string, categoryId: string): Promise<void> {
    const k = normalizeKeyword(keyword);
    if (!k) return;
    await db.runAsync(
      `INSERT INTO keyword_mappings (keyword, category_id, usage_count) VALUES (?, ?, 1)
       ON CONFLICT(keyword) DO UPDATE SET
         category_id = excluded.category_id,
         usage_count = keyword_mappings.usage_count + 1`,
      k, categoryId,
    );
  },
};
