import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Ledger } from '../types';

interface LedgerRow {
  id: string;
  key: string;
  name: string;
  is_default: number;
}

const map = (r: LedgerRow): Ledger => ({
  id: r.id,
  key: r.key,
  name: r.name,
  isDefault: r.is_default === 1,
});

function cleanName(name: string): string {
  const n = name.trim().replace(/\s+/g, ' ');
  if (!n) throw new Error('Ledger name cannot be empty');
  if (n.length > 40) throw new Error('Ledger name is too long');
  return n;
}

export const ledgerRepo = {
  async list(db: SQLiteDatabase): Promise<Ledger[]> {
    const rows = await db.getAllAsync<LedgerRow>('SELECT * FROM ledgers ORDER BY is_default DESC, rowid ASC');
    return rows.map(map);
  },

  async create(db: SQLiteDatabase, name: string): Promise<Ledger> {
    const id = `ldg_${randomUUID()}`;
    const ledger: Ledger = { id, key: id, name: cleanName(name), isDefault: false };
    await db.runAsync('INSERT INTO ledgers (id, key, name, is_default) VALUES (?, ?, ?, 0)', id, id, ledger.name);
    return ledger;
  },

  async rename(db: SQLiteDatabase, id: string, name: string): Promise<void> {
    await db.runAsync('UPDATE ledgers SET name = ? WHERE id = ?', cleanName(name), id);
  },
};
