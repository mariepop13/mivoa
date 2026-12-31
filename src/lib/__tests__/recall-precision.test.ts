import { describe, expect, it } from 'vitest';
import { focus, indexPrecision, searchPrecision } from '../recall-precision';
import { chooseLocalHits } from '../recall-selection';
import { expandProgress } from '../journal-threads';
import { searchMemory } from '../memory-search';
import type { Entry } from '../../repositories/types';

function note(id: string, content: string, date = '2025-05-16'): Entry {
  return {id, date, content, createdAt: date, updatedAt: date};
}

const query = 'Quel four a déclenché le disjoncteur, et surtout pas le frigo?';
const oven = 'Le four a déclenché le disjoncteur.';

describe('local recall contrasts', () => {
  it('returns a verbatim safe sentence from a mixed entry', () => {
    const entry = note('mixed', `Le frigo a gelé le jus de pomme. ${oven}`);
    const result = searchPrecision([entry], query, indexPrecision([entry]));
    expect(result.map(hit => hit.passage)).toEqual([oven]);
    expect(result[0].entry).toBe(entry);
  });

  it('abstains if a single sentence mixes the requested and rejected topics', () => {
    const entry = note('mixed', 'Le four a déclenché le disjoncteur et le frigo a gelé le jus.');
    expect(searchPrecision([entry], query, indexPrecision([entry]))).toEqual([]);
  });

  it('retains an explicit date when resolving mon char', () => {
    const entries = [note('right', 'Ma voiture fait un bruit étrange.'),
      note('wrong', 'Ma voiture est stationnée au parc.', '2025-05-17')];
    expect(searchPrecision(entries, 'Que dit mon char le 2025-05-16?', indexPrecision(entries))
      .map(hit => hit.entry.id)).toEqual(['right']);
  });

  it('resolves contrast scope the same way in NFC and NFD', () => {
    expect(focus(query.normalize('NFD'))).toEqual(focus(query));
    expect(focus(query.normalize('NFD'))).toEqual({
      positive: 'Quel four a déclenché le disjoncteur', negative: 'le frigo?',
    });
  });

  it('keeps the normal path with the flag off, in English and with concept records', () => {
    const eligibleEntries = [note('oven', oven)];
    const records = [{id:'oven',version:'2025-05-16',parts:[]}];
    for (const options of [
      {lang:'fr' as const, records: []},
      {lang:'en' as const, records: [], experiment:true},
      {lang:'fr' as const, records, experiment:true},
    ]) {
      const expected = expandProgress(searchMemory(eligibleEntries, query, options.records), eligibleEntries,
        query, options.records);
      expect(chooseLocalHits({eligibleEntries, query, ...options})).toEqual(expected);
    }
  });
});
