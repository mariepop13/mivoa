import { describe, expect, it } from 'vitest';
import { buildThreads, expandProgress } from '../journal-threads';
import { searchMemory } from '../memory-search';
import type { Entry } from '@/repositories/types';

function make(id: string, content: string, extra: Partial<Entry> = {}): Entry {
  const date = `2025-01-0${id}`;
  return { id, content, date, createdAt: date, updatedAt: date, ...extra };
}

const art = [
  make('1', 'Je veux reprendre la peinture.'),
  make('2', 'Mes pinceaux attendent sur la table.'),
  make('3', 'Mon premier ciel peint au port.'),
];
const meal = make('4', 'Le repas de famille était délicieux.');
const changes = 'Comment ma peinture a-t-elle évolué ?';

describe('local journal threads', () => {
  it('groups the painting notes, honors explicit links and orders groups by latest entry', () => {
    const other = make('5', 'Nous avons préparé des desserts.', { linkedEntryIds: ['4'] });
    const data = [other, art[2], art[0], meal, art[1], make('6', 'Mon vélo est cassé.')];
    expect(buildThreads(data)).toEqual([[meal, other], art]);
    expect(buildThreads([...data].reverse())).toEqual(buildThreads(data));
  });

  it('ignores drafts, blanks and generic recurring language', () => {
    expect(buildThreads([make('1', 'Aujourd\u2019hui encore, le matin.'), make('2', 'Encore ce matin.'),
      make('3', 'Peinture', { isDraft: true }), make('4', '  '), art[0]])).toEqual([]);
  });

  it('uses only current indexed passages, without an embedding request', () => {
    const vector = btoa('a'.repeat(256));
    const sea = make('5', 'Intro. Dessin marin.');
    const entries = [art[0], sea, meal];
    const records = entries.map(({ id, content, updatedAt }) => ({
      id, version: id === '4' ? 'old' : updatedAt,
      parts: [{ start: id === '5' ? 7 : 0, length: id === '5' ? 13 : content.length, tags: [], vector }],
    }));
    expect(buildThreads(entries, records)).toEqual([[art[0], sea]]);
    const semantic = [{ entry: sea, passage: 'Dessin marin.', score: 4 }];
    expect(expandProgress(semantic, entries, 'How has my artwork improved?', records)).toEqual(semantic);
    expect(expandProgress(searchMemory(entries, changes), entries, changes, records)[1].passage).toBe('Dessin marin.');
  });

  it('expands one matched hit into a chronology limited to three literal passages', () => {
    const last = make('5', 'Autre sujet. Un tableau à l\u2019aquarelle.');
    const entries = [...art, meal, last];
    const result = expandProgress(searchMemory([art[1]], changes), entries, changes, []);
    expect(result.map(h => h.entry.id)).toEqual(['1', '2', '5']);
    for (const hit of result) expect(hit.entry.content).toContain(hit.passage);
  });

  it('recognizes a single multi-day project for a generic progress question', () => {
    const project = [
      make('1', 'Je veux reprendre la peinture.'),
      make('2', 'J\u2019ai décidé de peindre quinze minutes après le déjeuner.'),
      make('3', 'J\u2019ai enfin peint le ciel autour du phare.'),
    ];
    const query = 'Est-ce que j\u2019ai fait des progrès dans mes projets personnels ?';
    expect(expandProgress([], [...project, meal], query, []).map(hit => hit.entry)).toEqual(project);
    expect(expandProgress([], [...project, meal], 'Mes progrès en musique ?', [])).toEqual([]);
  });

  const lighthouse = [
    make('1', 'Je veux reprendre la peinture à l’aquarelle. Mon idée est de peindre le vieux phare.'),
    make('2', 'J’ai décidé de peindre quinze minutes après le déjeuner.'),
    make('3', 'J’ai enfin peint le ciel autour du phare.'),
  ];
  const bike = make('4', 'J’ai enfin réparé le phare de mon vélo.', { title: 'Phare de vélo' });
  const creativeQuestion = 'Est-ce que j’avance dans mes projets créatifs même quand j’ai peu de temps ?';
  const namedQuestion = 'Est-ce que je progresse dans mon aquarelle du phare ?';

  it.each([creativeQuestion, namedQuestion])('finds the same three grounded sources for %s', query => {
    const entries = [...lighthouse, bike, meal];
    const result = expandProgress(searchMemory(entries, query), entries, query, []);
    expect(result.map(hit => hit.entry)).toEqual(lighthouse);
    for (const hit of result) expect(hit.entry.content).toContain(hit.passage);
    expect(result[1].passage).toContain('quinze minutes');
  });

  it('does not join different activities on one ambiguous noun', () => {
    const titled = lighthouse.map(note => ({ ...note, title: 'Aquarelle du phare' }));
    expect(buildThreads([...titled, bike])).toEqual([titled]);
    expect(expandProgress(searchMemory([bike], namedQuestion), [bike], namedQuestion, [])).toEqual([]);
  });

  it('does not guess between two creative projects or reconstruct an excluded milestone', () => {
    const other = [make('5', 'Je veux écrire un roman.'), make('6', 'J’ai décidé d’écrire deux pages.'),
      make('7', 'J’ai enfin écrit le premier chapitre.')];
    expect(expandProgress([], [...lighthouse, ...other], creativeQuestion, [])).toEqual([]);
    expect(expandProgress([], [lighthouse[0], lighthouse[2], bike], creativeQuestion, [])).toEqual([]);
  });

  it('does not fall back to unrelated notes, stale hits or absent topics', () => {
    const hits = searchMemory(art, changes);
    expect(expandProgress(hits, [meal], changes, [])).toEqual([]);
    expect(expandProgress(hits, art, 'How has my sleep improved?', [])).toEqual([]);
    expect(expandProgress([], art, 'Quels progrès ?', [])).toEqual([]);
    expect(expandProgress(hits, [...art, meal], 'Peinture', [])).toEqual(hits);
  });
});
