import { format, subMonths } from 'date-fns';
import type { Entry } from '@/repositories/types';

export const emptySearch = { words: '', themes: '', moods: '', characters: '', from: '', to: '' };
export type JournalSearch = typeof emptySearch;
export const facets = ['themes', 'moods', 'characters'] as const;

function fold(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function findEntries(entries: Entry[], query: JournalSearch): Entry[] {
  const words = fold(query.words).split(/\s+/);
  return entries.filter(entry => {
    if (query.from && entry.date < query.from) return false;
    if (query.to && entry.date > query.to) return false;
    if (!facets.every(key => !query[key] ||
      entry[key]?.some(value => fold(value) === fold(query[key])))) return false;
    if (!words[0]) return true;
    const text = fold([entry.title, entry.content, ...facets.flatMap(key => entry[key] ?? []),
      ...(entry.conversationHistory ?? []).map(message => message.content)].join(' '));
    return words.every(word => text.includes(word));
  }).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
}

export function pastEntries(entries: Entry[], today: Date, months: number): { date: string; matches: Entry[] } {
  const date = format(subMonths(today, months), 'yyyy-MM-dd');
  const matches = entries.filter(entry => !entry.isDraft && entry.content.trim() && entry.date === date);
  return { date, matches };
}

export function sourceTitles(entry: Entry): string[] {
  const sources = entry.conversationHistory?.flatMap(message => message.threadSources ?? []) ?? [];
  return [...new Map(sources.map(source => [source.id, source.title || source.date])).values()];
}

export function listThreads(entries: Entry[]): Entry[] {
  return entries.filter(entry => sourceTitles(entry).length > 0 || entry.conversationHistory?.some(msg => msg.memoryRefs?.length))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
