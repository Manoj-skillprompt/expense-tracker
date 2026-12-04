import { useSettings } from '@/context/SettingsContext';
import { useReferenceDataContext } from '@/context/ReferenceDataContext';
import type { Ledger } from '@/db/types';

/** Accounts, categories and ledgers (shared, loaded once per data change) + the active ledger. */
export function useReferenceData() {
  const data = useReferenceDataContext();
  const { activeLedgerId } = useSettings();
  // Saved choice if it still exists (a restore may have removed it), else the default ledger.
  const activeLedger: Ledger | undefined =
    (activeLedgerId ? data.ledgerById.get(activeLedgerId) : undefined) ??
    data.ledgers.find((l) => l.isDefault) ??
    data.ledgers[0];
  return { ...data, activeLedger };
}
