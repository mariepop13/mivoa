import { addDays, addWeeks, format, startOfWeek } from 'date-fns';
import { enUS, fr } from 'date-fns/locale';
import type { Entry } from '@/repositories/types';
import { journalReflection } from './journal-guide';
import { terms } from './memory-search';

export function weekRange(now: Date, offset: number, french: boolean) {
  const monday = startOfWeek(addWeeks(now, offset), { weekStartsOn: 1 });
  const sunday = addDays(monday, 6);
  const label = (date: Date) => format(date, 'd MMM yyyy', { locale: french ? fr : enUS });
  return { start: format(monday, 'yyyy-MM-dd'), end: format(sunday, 'yyyy-MM-dd'),
    title: label(monday) + ' – ' + label(sunday) };
}

export function weeklyReview(entries: Entry[], range: { start: string; end: string }, french: boolean) {
  const notes = entries.filter(e => !e.isDraft && e.content.trim() && e.date >= range.start && e.date <= range.end)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const words = new Map<string, Set<string>>();
  for (const entry of notes) {
    for (const word of terms(entry.content)) {
      if (word.length < 5 || /^(apres|depuis|cette|quand|pendant|avant|autre|alors|aussi|jamais|apprendre|could|would|every|after)$/.test(word)) continue;
      const dates = words.get(word) ?? new Set<string>();
      dates.add(entry.date);
      words.set(word, dates);
    }
  }
  const recurring = [...words].filter(([, dates]) => dates.size > 1)
    .sort((a, b) => b[1].size - a[1].size)[0];
  const reflections = notes.map(e => ({ entry: e, ...journalReflection(e.content, french ? 'fr' : 'en') }));
  const emotions = reflections.filter(r => r.emotions);
  const insight = reflections.filter(r => r.discovery).at(-1);
  return { notes, days: new Set(notes.map(e => e.date)).size, recurring, emotions, insight };
}

export function intentionFrom(entries: Entry[]): string | undefined {
  for (const e of [...entries].reverse()) {
    const match = e.content.match(/(?:^|[.!?\n]\s*)(?:je veux|je souhaite|j['\u2019]aimerais|j['\u2019]ai décidé de|i want to|i plan to|i would like to)\s+([^.!?\n]{3,120})(?:[.!?\n]|$)/i);
    if (match) return match[1][0].toUpperCase() + match[1].slice(1);
  }
}
