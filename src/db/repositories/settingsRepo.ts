import type { SQLiteDatabase } from 'expo-sqlite';

export const settingsRepo = {
  async get(db: SQLiteDatabase, key: string): Promise<string | null> {
    const row = await db.getFirstAsync<{ value: string | null }>(
      'SELECT value FROM app_settings WHERE key = ?',
      key,
    );
    return row?.value ?? null;
  },

  async all(db: SQLiteDatabase): Promise<Record<string, string>> {
    const rows = await db.getAllAsync<{ key: string; value: string | null }>('SELECT key, value FROM app_settings');
    const out: Record<string, string> = {};
    for (const r of rows) if (r.value !== null) out[r.key] = r.value;
    return out;
  },

  async set(db: SQLiteDatabase, key: string, value: string): Promise<void> {
    await db.runAsync(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key, value,
    );
  },
};
