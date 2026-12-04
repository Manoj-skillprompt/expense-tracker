import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useDataVersion } from '@/context/DataContext';
import { accountRepo } from '@/db/repositories/accountRepo';
import { categoryRepo } from '@/db/repositories/categoryRepo';
import { ledgerRepo } from '@/db/repositories/ledgerRepo';
import type { Account, Category, Ledger } from '@/db/types';

interface ReferenceData {
  accounts: Account[];
  categories: Category[];
  ledgers: Ledger[];
  accountById: Map<string, Account>;
  categoryById: Map<string, Category>;
  ledgerById: Map<string, Ledger>;
  loaded: boolean;
}

const ReferenceDataContext = createContext<ReferenceData | null>(null);

/**
 * Loads accounts / categories / ledgers ONCE per data change and shares them with
 * every screen (instead of each mounted screen running its own 3 queries).
 */
export function ReferenceDataProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const { version } = useDataVersion();
  const [lists, setLists] = useState<{ accounts: Account[]; categories: Category[]; ledgers: Ledger[] } | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([accountRepo.list(db), categoryRepo.list(db), ledgerRepo.list(db)]).then(([accounts, categories, ledgers]) => {
      if (alive) setLists({ accounts, categories, ledgers });
    });
    return () => {
      alive = false;
    };
  }, [db, version]);

  const value = useMemo<ReferenceData>(() => {
    const accounts = lists?.accounts ?? [];
    const categories = lists?.categories ?? [];
    const ledgers = lists?.ledgers ?? [];
    return {
      accounts,
      categories,
      ledgers,
      accountById: new Map(accounts.map((a) => [a.id, a])),
      categoryById: new Map(categories.map((c) => [c.id, c])),
      ledgerById: new Map(ledgers.map((l) => [l.id, l])),
      loaded: lists !== null,
    };
  }, [lists]);

  return <ReferenceDataContext.Provider value={value}>{children}</ReferenceDataContext.Provider>;
}

export function useReferenceDataContext(): ReferenceData {
  const ctx = useContext(ReferenceDataContext);
  if (!ctx) throw new Error('useReferenceData must be used inside <ReferenceDataProvider>');
  return ctx;
}
