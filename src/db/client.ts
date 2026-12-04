import type { SQLiteDatabase } from 'expo-sqlite';

import { migrate } from './migrations';
import { SEED_VERSION, seed } from './seed';

export const DATABASE_NAME = 'expense-tracker.db';

/**
 * Runs once when <SQLiteProvider onInit> opens the DB: pragmas, schema, seed.
 * Everything else goes through src/db/repositories so a sync layer can be
 * inserted later without touching UI code.
 * busy_timeout: the background backup task opens a second connection, so wait
 * for the other writer instead of failing with SQLITE_BUSY.
 */
export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  await migrate(db);
  // Seeding is ~75 inserts; only redo it when the seed data itself changes (keeps cold start fast).
  const seeded = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_settings WHERE key = 'seed_version'");
  if (seeded?.value !== String(SEED_VERSION)) {
    await seed(db);
    await db.runAsync(
      "INSERT INTO app_settings (key, value) VALUES ('seed_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      String(SEED_VERSION),
    );
  }
}

export type { SQLiteDatabase };
