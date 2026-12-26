import { describe, expect, it } from 'vitest';
import type { Entry } from '@/repositories/types';
import { searchMemory } from '../memory-search';

function entry(id: string, content: string, extra: Partial<Entry> = {}): Entry {
  const date = '2025-01-01';
  return { id, content, date, createdAt: date, updatedAt: date, ...extra };
}

describe('searchMemory', () => {
  it('finds a relevant passage across French and English variants without sending adjacent text', () => {
    const passage = 'Mon aquarelle du phare avance !';
    const entries = [entry('old', `Privé. ${passage} Toute autre chose.`), entry('new', 'Le repas était bon.')];
    for (const query of ["J'ai encore perdu la motivation de peindre.", 'Painting', 'mes peintures']) {
      expect(searchMemory(entries, query).map(hit => hit.passage)).toEqual([passage]);
    }
  });

  it('normalizes accents and matches words, not substrings', () => {
    const entries = [entry('a', 'Mon départ à Québec.')];
    expect(searchMemory(entries, 'QUEBEC')).toHaveLength(1);
    expect(searchMemory(entries, 'art')).toEqual([]);
  });

  it('returns no context for generic or empty requests', () => {
    const entries = [entry('a', "Bonjour, comment vas-tu aujourd'hui ? Hello again!")];
    for (const query of ['', '  ', 'Bonjour !', 'Hello again!', 'Comment ça va ?', '123...']) {
      expect(searchMemory(entries, query)).toEqual([]);
    }
  });

  it('ignores drafts, blank entries and matches only present in history or metadata', () => {
    const entries = [
      entry('a', 'Peinture', { isDraft: true }),
      entry('b', ' ', { title: 'Peinture' }),
      entry('c', 'Autre sujet', {
        themes: ['Peinture'], conversationHistory: [{ role: 'user', content: 'Peinture', timestamp: '2025-01-01' }],
      }),
    ];
    expect(searchMemory(entries, 'aquarelle')).toEqual([]);
  });

  it('finds late matches in long lines and returns a bounded literal substring', () => {
    const body = `${'matin '.repeat(500)}Mon nouveau pinceau est prêt ${'soir '.repeat(180)}`;
    const [hit] = searchMemory([entry('a', body)], 'peinture');
    expect(hit.passage).toContain('pinceau');
    expect(hit.passage.length).toBeLessThanOrEqual(320);
    expect(body).toContain(hit.passage);
  });

  it('caps results and ranks direct matches, labels, then recency with stable ties', () => {
    const entries = [
      entry('c', 'Peinture.', { date: '2025-03-01' }),
      entry('b', 'Peinture.', { date: '2025-03-01' }),
      entry('a', 'Peinture.', { themes: ['Aquarelle'] }),
      entry('z', 'Aquarelle du phare.', { date: '2024-01-01' }),
    ];
    const result = searchMemory(entries, 'peindre le phare');
    expect(result.map(hit => hit.entry.id)).toEqual(['z', 'a', 'b']);
    expect(searchMemory([...entries].reverse(), 'peindre le phare')).toEqual(result);
    expect(entries[0].id).toEqual('c');
  });
});
