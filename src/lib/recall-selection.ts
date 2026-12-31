import { expandProgress, isProgressRecall } from './journal-threads';
import { searchMemory } from './memory-search';
import type { Entry } from '../repositories/types';
import { focus, indexPrecision, searchPrecision } from './recall-precision';

type Records = NonNullable<Parameters<typeof searchMemory>[2]>;
type Options = {
  eligibleEntries: Entry[];
  query: string;
  records: Records;
  lang: 'en' | 'fr';
  vector?: string;
  experiment?: boolean;
};

// Call after the existing local-only, pause, exclusion and current-entry checks.
export function chooseLocalHits(options: Options): ReturnType<typeof searchMemory> {
  const {eligibleEntries, query, records, lang, vector, experiment = false} = options;
  if (experiment && lang === 'fr' && !vector && records.length === 0) {
    const scope = focus(query);
    if (!scope) return [];
    if (!scope.negative && isProgressRecall(query)) {
      return expandProgress(searchMemory(eligibleEntries, query, records), eligibleEntries, query, records);
    }
    return searchPrecision(eligibleEntries, query, indexPrecision(eligibleEntries));
  }
  return expandProgress(searchMemory(eligibleEntries, query, records, vector), eligibleEntries, query, records);
}
