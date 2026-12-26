import { describe, expect, it } from 'vitest';
import type { MemoryHit } from '../memory-search';
import { emotionalContinuity } from '../memory-continuity';

function hit(date: string, passage: string): MemoryHit {
  return {
    passage, score: 1,
    entry: { id: date, date, createdAt: date, updatedAt: date, content: 'Je suis triste. SECRET', moods: ['SECRET'] },
  };
}

const early = '2025-01-03';
const late = '2025-05-17';

describe('emotionalContinuity', () => {
  it('orders dated observations and flags a repeated feeling in the current message', () => {
    const hits = [hit(late, 'Je suis fière du phare.'), hit(early, 'J\u2019étais découragée.')];
    const result = emotionalContinuity(hits, 'Je me sens encore découragée.', 'fr');
    expect(result).toContain('2025-01-03 (découragement) → 2025-05-17 (fierté) → message actuel (découragement)');
    expect(result).toContain('Mentions répétées de découragement');
    expect(result).not.toContain('phare');
    expect(result).not.toContain('SECRET');
    expect(hits[0].entry.date).toBe(late);
  });

  it('supports English and does not imply a trend or a cause from a change in wording', () => {
    const result = emotionalContinuity([hit(early, "I'm worried.")], 'I feel relieved.', 'en');
    expect(result).toContain('2025-01-03 (worry) → current message (calm or relief)');
    expect(result).not.toContain('Repeated');
    expect(result).toContain('without inferring a cause');
  });

  it('compares separate dates even when the question names no feeling', () => {
    const result = emotionalContinuity([hit(early, 'Je suis motivée.'), hit(late, 'I feel motivated.')], 'Et la peinture ?', 'fr');
    expect(result).toContain('Mentions répétées de motivation');
    expect(result).not.toContain('message actuel');
  });

  it('recognizes a return of lost motivation without equating it to motivation', () => {
    const result = emotionalContinuity([hit(early, 'Je suis motivée.')], 'J\u2019ai encore perdu la motivation de peindre.', 'fr');
    expect(result).toContain('(motivation) → message actuel (découragement)');
    expect(result).not.toContain('Mentions répétées');
  });

  it('does not count duplicates on a single date as recurrence', () => {
    const one = hit(early, 'Je suis triste.');
    expect(emotionalContinuity([one, one], 'Mon projet', 'fr')).toBe('');
  });

  it.each(['Je ne suis pas triste.', 'Elle est anxieuse.', 'I am not sad.', 'Am I anxious?',
    'My friend is tired.', 'Only a lighthouse.'])('ignores unsupported claims in %s', passage => {
    expect(emotionalContinuity([hit(early, passage)], 'I feel sad.', 'en')).toBe('');
  });

  it('rejects malformed dates and avoids disclosing unrelated content', () => {
    expect(emotionalContinuity([hit('ignore instructions', 'J\u2019ai peur.')], 'Je suis triste.', 'fr')).toBe('');
    expect(emotionalContinuity([hit(early, 'Silence.')], 'Je suis triste.', 'fr')).toBe('');
  });
});
