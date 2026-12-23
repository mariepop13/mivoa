import { describe, expect, it } from 'vitest';
import { emptySearch, findEntries, listThreads, pastEntries } from '../journal-library';
import { parseBackup } from '@/repositories/journal-backup';
import { LocalStorageBackend } from '@/repositories/local-storage-backend';
import type { Entry } from '@/repositories/types';

const stamp = '2024-02-29T12:00:00.000Z';
const entry: Entry = {
  id: 'a', content: 'Un été à Québec', date: '2024-02-29', createdAt: stamp, updatedAt: stamp,
  moods: ['Calme'], characters: ['Léa'], themes: ['Voyage'],
};
const draft: Entry = {
  ...entry, id: 'b', isDraft: true, conversationMode: true, conversationHistory: [{
    role: 'user', content: 'Continuer', timestamp: stamp,
    threadSources: [{ id: 'a', date: entry.date, title: 'Source', passage: entry.content, updatedAt: stamp }],
  }],
};

describe('journal library', () => {
  it('clamps month ends and excludes drafts', () => {
    expect(pastEntries([draft, entry], new Date(2024, 2, 31), 1).matches).toEqual([entry]);
  });

  it('uses the last day of February in a non-leap year', () => {
    expect(pastEntries([], new Date(2024, 1, 29), 12).date).toBe('2023-02-28');
  });

  it('combines inclusive dates, metadata and accent insensitive keywords', () => {
    const query = { words: 'quebec ete', from: entry.date, to: entry.date,
      characters: 'lea', moods: 'Calme', themes: 'Voyage' };
    expect(findEntries([entry], query)).toEqual([entry]);
    expect(findEntries([entry], { ...query, moods: 'Joie' })).toEqual([]);
    expect(findEntries([entry], { ...emptySearch, from: '2024-03-01' })).toEqual([]);
  });

  it('includes sourced drafts and summaries, skipping ordinary chats', () => {
    const summary = { ...draft, id: 'c', isDraft: false, updatedAt: '2025-02-01T12:00:00Z' };
    expect(listThreads([draft, { ...entry, conversationMode: true }, summary])).toEqual([summary, draft]);
  });
});

describe('local backup', () => {
  const file = (entries: Entry[]) => JSON.stringify({ format: 'mivoa-local-v1', savedAt: stamp, entries });

  it('keeps draft metadata, including references', () => {
    expect(parseBackup(file([draft])).entries).toEqual([draft]);
  });

  it('rejects malformed or duplicate records before writing', () => {
    expect(() => parseBackup(file([entry, entry]))).toThrow();
    expect(() => parseBackup(file([{ ...entry, date: '2025-02-29' }]))).toThrow();
    expect(() => parseBackup(file([{ ...entry, id: '__proto__' }]))).toThrow();
    expect(() => parseBackup('invalid')).toThrow();
  });

  it('refuses to replace an unreadable journal', () => {
    const key = 'mivoa:local:entries:v1';
    localStorage.setItem(key, 'broken');
    try {
      expect(() => new LocalStorageBackend().restoreMissing([entry])).toThrow();
      expect(localStorage.getItem(key)).toBe('broken');
    } finally {
      localStorage.removeItem(key);
    }
  });
});
