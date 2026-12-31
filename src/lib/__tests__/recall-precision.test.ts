import { describe, expect, it } from 'vitest';
import { focus, indexPrecision, searchPrecision } from '../recall-precision';
import { chooseLocalHits } from '../recall-selection';
import { expandProgress } from '../journal-threads';
import { searchMemory } from '../memory-search';
import type { Entry } from '../../repositories/types';

function note(id: string, content: string, date = '2025-05-16'): Entry {
  return {id, date, content, createdAt: date, updatedAt: date};
}

const frenchContrast = 'Quel four a déclenché le disjoncteur, et surtout pas le frigo?';
const frenchOven = 'Le four a déclenché le disjoncteur.';

describe('local recall contrasts', () => {
  it('returns a verbatim safe sentence from a mixed entry', () => {
    const entry = note('mixed', `Le frigo a gelé le jus de pomme. ${frenchOven}`);
    const result = searchPrecision([entry], frenchContrast, indexPrecision([entry]));
    expect(result.map(hit => hit.passage)).toEqual([frenchOven]);
    expect(result[0].entry).toBe(entry);
  });

  it('abstains when two topics have no independent clauses', () => {
    const entry = note('mixed', 'Le four a déclenché le disjoncteur à côté du frigo.');
    expect(searchPrecision([entry], frenchContrast, indexPrecision([entry]))).toEqual([]);
  });

  it.each([
    { order: 'requested clause first', content: 'Le radiateur a vibré dans le salon et le climatiseur a inondé la véranda.' },
    { order: 'excluded clause first', content: 'Le climatiseur a inondé la véranda et Le radiateur a vibré dans le salon.' },
  ])('recalls a verbatim independent clause with the $order', ({ content }) => {
    const entry = note('mixed', content);
    const input = 'Quel radiateur a vibré dans le salon, et surtout pas le climatiseur?'.normalize('NFD');
    const [hit] = searchPrecision([entry], input, indexPrecision([entry]));
    expect(hit.passage.replace(/\.$/, '')).toBe('Le radiateur a vibré dans le salon');
    expect(content).toContain(hit.passage);
    expect(hit.passage).not.toContain('climatiseur');
  });

  it('preserves a negated fact in the exact excerpt and obeys recall opt-out', () => {
    const content = 'Le radiateur n’a pas vibré dans le salon et le climatiseur a inondé la véranda.';
    const entry = note('mixed', content);
    const records = indexPrecision([entry]);
    const match = searchPrecision([entry], 'Le radiateur a vibré dans le salon, mais pas le climatiseur?', records);
    expect(match[0].passage).toBe('Le radiateur n’a pas vibré dans le salon');
    expect(searchPrecision([entry], 'Laisse faire le radiateur pour cette conversation.', records)).toEqual([]);
  });

  it('does not split a continuation with no new subject', () => {
    const entry = note('causal', 'Le radiateur a vibré dans le salon et a fini par déranger le climatiseur.');
    expect(searchPrecision([entry], 'Quel radiateur a vibré, mais pas le climatiseur?', indexPrecision([entry])))
      .toEqual([]);
  });

  it('retains an explicit date when resolving a Quebec French vehicle alias', () => {
    const entries = [note('right', 'Ma voiture fait un bruit étrange.'),
      note('wrong', 'Ma voiture est stationnée au parc.', '2025-05-17')];
    expect(searchPrecision(entries, 'Que dit mon char le 2025-05-16?', indexPrecision(entries))
      .map(hit => hit.entry.id)).toEqual(['right']);
  });

  it('resolves contrast scope the same way in NFC and NFD', () => {
    expect(focus(frenchContrast.normalize('NFD'))).toEqual(focus(frenchContrast));
    expect(focus(frenchContrast.normalize('NFD'))).toEqual({
      positive: 'Quel four a déclenché le disjoncteur', negative: 'le frigo?',
    });
  });

});

describe('local recall selection', () => {
  it.each([
    {
      scenario: 'a mixed sentence',
      eligibleEntries: [note('mixed', 'The radiator rattled in the hall and the air conditioner flooded the porch.')],
      query: 'Which radiator rattled in the hall, but not the air conditioner?',
      sourceId: 'mixed',
    },
    {
      scenario: 'an explicitly negated fact',
      eligibleEntries: [note('negative', 'The radiator did not rattle in the hall on Monday.')],
      query: 'Which radiator did not rattle in the hall on Monday?',
      sourceId: 'negative',
    },
    {
      scenario: 'a dated vehicle request',
      eligibleEntries: [note('right', 'My car stalled on the hill.'),
        note('wrong', 'My car idled in the parking lot.', '2025-05-17')],
      query: 'What happened to my car on 2025-05-16?',
      sourceId: 'right',
    },
  ])('keeps the English baseline for $scenario even with opt-in set', ({eligibleEntries, query, sourceId}) => {
    const baseline = expandProgress(searchMemory(eligibleEntries, query), eligibleEntries, query, []);
    const hits = chooseLocalHits({eligibleEntries, query, lang:'en', records:[], experiment:true});
    expect(hits).toEqual(baseline);
    expect(hits.map(hit => hit.entry.id)).toEqual([sourceId]);
    expect(hits[0].passage).toBe(eligibleEntries.find(entry => entry.id === sourceId)?.content);
  });

  it('keeps the normal path with either the flag off or existing concept records', () => {
    const eligibleEntries = [note('oven', 'The convection oven tripped the circuit breaker.')];
    const query = 'Which oven tripped the circuit breaker?';
    const records = [{id:'oven',version:'2025-05-16',parts:[]}];
    for (const options of [{records: []}, {records, experiment:true}]) {
      const expected = expandProgress(searchMemory(eligibleEntries, query, options.records), eligibleEntries,
        query, options.records);
      expect(chooseLocalHits({eligibleEntries, query, lang:'fr', ...options})).toEqual(expected);
    }
  });
});
