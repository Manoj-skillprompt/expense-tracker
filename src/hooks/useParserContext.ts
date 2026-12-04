import { useMemo } from 'react';

import { keywordRepo } from '@/db/repositories/keywordRepo';
import { buildParserContext, type ParserContext } from '@/utils/expenseParser';

import { useQuery } from './useQuery';
import { useReferenceData } from './useReferenceData';

/** Parser context (accounts, categories, learned keywords); rebuilt after data changes. */
export function useParserContext(): ParserContext | null {
  const { accounts, categories, loaded } = useReferenceData();
  const { data: keywords } = useQuery((db) => keywordRepo.list(db), []);
  return useMemo(
    () => (loaded && keywords ? buildParserContext({ accounts, categories, keywords }) : null),
    [accounts, categories, keywords, loaded],
  );
}
