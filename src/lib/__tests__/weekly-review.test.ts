import { describe, expect, it } from 'vitest';
import { weekRange, weeklyReview, intentionFrom } from '../weekly-review';

function note(date: string, content: string) {
  return { date, id: date, content, createdAt: date, updatedAt: date };
}

describe('Local weekly review', () => {
  const range = weekRange(new Date(2026, 0, 1, 12), 0, true);
  it('uses complete local weeks across years', () => {
    expect(range.start).toBe('2025-12-29');
    expect(range.end).toBe('2026-01-04');
  });
  it('only counts distinct days and keeps the words of the journal', () => {
    const result = weeklyReview([note('2025-12-28', 'SECRET'), note('2025-12-29', 'Je veux peindre.'),
      note('2026-01-01', 'Je suis fière. Je peins.'), note('2026-01-04', 'Je peins.'),
      { ...note('2026-01-03', 'SECRET'), isDraft: true }], range, true);
    expect(result.days).toBe(3);
    expect(result.recurring?.[1].size).toBe(3);
    expect(result.emotions[0].emotions).toBe('Je suis fière.');
    expect(intentionFrom(result.notes)).toBe('Peindre');
    expect(JSON.stringify(result)).not.toContain('SECRET');
  });
});
