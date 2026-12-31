import { describe, expect, it } from 'vitest';
import { focus } from '../recall-precision';
import { chooseLocalHits } from '../recall-selection';
import { expandProgress } from '../journal-threads';
import { searchMemory } from '../memory-search';
import { englishRecall } from '../recall-profiles/en';
import { frenchRecall } from '../recall-profiles/fr';
import { englishCases } from './fixtures/recall-en';
import { frenchCases, frenchContrast } from './fixtures/recall-fr';

for (const {lang, cases} of [{lang:'en', cases:englishCases}, {lang:'fr', cases:frenchCases}]) {
  describe('experimental recall profile ' + lang, () => {
    it.each(cases)('returns only the expected literal excerpts for $id', ({entries, query, expected}) => {
      const hits = chooseLocalHits({eligibleEntries:entries, query, lang, records:[], experiment:true});
      expect(hits.map(hit => hit.passage)).toEqual(expected);
      expect(hits.every(hit => hit.entry.content.includes(hit.passage))).toBe(true);
    });
  });
}

describe('local recall selection', () => {
  const mixed = englishCases[0];
  const records = [{id:'mixed',version:'2025-05-16',parts:[]}];

  it.each([
    {label:'switch off', lang:'en', experiment:false, records:[]},
    {label:'unsupported profile', lang:'es', experiment:true, records:[]},
    {label:'existing concept index', lang:'en', experiment:true, records},
  ])('restores the established results with $label', ({lang, experiment, records}) => {
    const {entries, query} = mixed;
    const baseline = expandProgress(searchMemory(entries, query, records), entries, query, records);
    expect(chooseLocalHits({eligibleEntries:entries, query, lang, experiment, records})).toEqual(baseline);
    expect(baseline[0].passage).toBe(entries[0].content);
  });

  it('does not interpret factual English negation as a recall opt-out', () => {
    const query = 'The radiator did not rattle in the hall.';
    expect(focus(query, englishRecall)).toEqual({positive:query, negative:''});
  });

  it('locates the French contrast identically in NFC and NFD', () => {
    expect(focus(frenchContrast.normalize('NFD'), frenchRecall)).toEqual(focus(frenchContrast, frenchRecall));
    expect(focus(frenchContrast, frenchRecall)?.negative).toBe('le climatiseur?');
  });
});
