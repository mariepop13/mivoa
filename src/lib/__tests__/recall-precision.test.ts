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

  it('abstains when two topics have no independent clauses', () => {
    const entry = note('mixed', 'Le four a déclenché le disjoncteur à côté du frigo.');
    expect(searchPrecision([entry], query, indexPrecision([entry]))).toEqual([]);
  });

  it.each([
    'Le radiateur a vibré dans le salon et le climatiseur a inondé la véranda.',
    'Le climatiseur a inondé la véranda et Le radiateur a vibré dans le salon.',
  ])('recalls a verbatim independent clause from %s', content => {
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

  it('leaves the equivalent English mixed sentence on the existing recall path', () => {
    const entry = note('mixed', 'The radiator rattled in the hall and the air conditioner flooded the porch.');
    const input = 'Which radiator rattled in the hall, but not the air conditioner?';
    const hits = chooseLocalHits({eligibleEntries:[entry], query:input, lang:'en', records:[], experiment:true});
    expect(hits).toEqual(expandProgress(searchMemory([entry], input), [entry], input, []));
    expect(hits[0].passage).toBe(entry.content);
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
