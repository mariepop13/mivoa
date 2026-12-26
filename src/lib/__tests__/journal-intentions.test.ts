import { describe, expect, it } from 'vitest';
import { changeIntentions, parseIntentions, weekCount } from '../journal-intentions';

const start = '2026-03-02';
const end = '2026-03-08';
const id = 'a';
const sample = { id, label: 'Aquarelle', archived: false, sessions: ['2026-03-01', start, end, end, '2026-03-09'] };

describe('local journal intentions', () => {
  it('trims custom labels and keeps multiple sessions on the same date', () => {
    const initial = changeIntentions([], { type: 'create', id, label: '  Peindre  ' });
    const once = changeIntentions(initial, { type: 'record', id, date: start });
    const twice = changeIntentions(once, { type: 'record', id, date: start });
    expect(parseIntentions(JSON.stringify(twice))).toEqual([{ id, label: 'Peindre', archived: false, sessions: [start, start] }]);
    expect(initial[0].sessions).toEqual([]);
  });

  it('counts both boundaries and undoes only the last session of the chosen week', () => {
    expect(weekCount(sample, start, end)).toBe(3);
    const next = changeIntentions([sample], { type: 'undo', id, start, end });
    expect(next[0].sessions).toEqual(['2026-03-01', start, end, '2026-03-09']);
    expect(weekCount(next[0], start, end)).toBe(2);
  });

  it('keeps sessions through edits, archival and resumption', () => {
    const edited = changeIntentions([sample], { type: 'edit', id, label: 'Dessiner' });
    const archived = changeIntentions(edited, { type: 'archive', id });
    expect(archived[0].archived).toBe(true);
    expect(changeIntentions(archived, { type: 'record', id, date: start })).toEqual(archived);
    expect(changeIntentions(archived, { type: 'resume', id })).toEqual([{ ...sample, label: 'Dessiner' }]);
  });

  it('rejects corrupt storage, impossible dates, duplicate identifiers and stale updates', () => {
    expect(parseIntentions('broken')).toBeNull();
    expect(parseIntentions(JSON.stringify([sample, sample]))).toBeNull();
    expect(() => changeIntentions([sample], { type: 'record', id, date: '2026-02-30' })).toThrow();
    expect(() => changeIntentions([], { type: 'edit', id, label: 'Stale' })).toThrow();
    expect(() => changeIntentions([], { type: 'create', id, label: ' ' })).toThrow();
  });
});
