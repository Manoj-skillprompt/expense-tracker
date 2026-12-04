import { budgetRepo } from '@/db/repositories/budgetRepo';
import { transactionRepo } from '@/db/repositories/transactionRepo';
import { summarizeBudgets, type BudgetSummary } from '@/utils/budgets';

import { useCycle } from './useCycle';
import { useQuery } from './useQuery';
import { useReferenceData } from './useReferenceData';

/** Budgets vs spending in the current cycle, for the active ledger. */
export function useBudgets(): { summary: BudgetSummary | undefined; cycle: ReturnType<typeof useCycle> } {
  const cycle = useCycle();
  const { activeLedger } = useReferenceData();
  const ledgerId = activeLedger?.id ?? null;
  const { data } = useQuery(
    async (db) => {
      const [budgets, spend] = await Promise.all([
        budgetRepo.list(db),
        transactionRepo.spendByCategory(db, cycle.startIso, cycle.endIso, ledgerId),
      ]);
      return summarizeBudgets(budgets, spend);
    },
    [cycle.startIso, cycle.endIso, ledgerId],
  );
  return { summary: data, cycle };
}
