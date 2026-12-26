import { format, isMatch } from 'date-fns';
import { z } from 'zod';
import type { Entry } from './types';

const id = z.string().min(1).refine(value => !Object.hasOwn(Object.prototype, value));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => isMatch(value, 'yyyy-MM-dd'));
const instant = z.string().refine(value => Number.isFinite(Date.parse(value)));
const strings = z.array(z.string()).optional();
const source = z.object({ id, updatedAt: instant, date, title: z.string(), passage: z.string() }).strict();
const message = z.object({
  role: z.enum(['assistant', 'user']), content: z.string(), timestamp: instant,
  memoryRefs: z.array(z.object({
    id, updatedAt: instant, start: z.number().int().nonnegative(), length: z.number().int().min(1).max(320),
  }).strict()).max(3).optional(),
  threadSources: z.array(source).min(1).max(3).optional(),
}).strict();

const record = z.object({
  id, date, content: z.string(), title: z.string().optional(), createdAt: instant, updatedAt: instant,
  moods: strings, themes: strings, characters: strings, places: strings, keyTakeaways: strings,
  moodEmojis: z.record(z.string(), z.string()).optional(), themeEmojis: z.record(z.string(), z.string()).optional(),
  subjectEmoji: z.string().optional(), aiProcessedAt: instant.optional(), linkedEntryIds: z.array(id).optional(),
  isDraft: z.boolean().optional(), conversationMode: z.boolean().optional(),
  conversationHistory: z.array(message).optional(), summaryGeneratedAt: instant.optional(),
}).strict();

const archive = z.object({
  format: z.literal('mivoa-local-v1'), savedAt: instant, entries: z.array(record).min(1),
}).strict().refine(value => new Set(value.entries.map(entry => entry.id)).size === value.entries.length);

export function downloadBackup(entries: Entry[]): void {
  const now = new Date();
  const snapshot = archive.parse({ format: 'mivoa-local-v1', savedAt: now.toISOString(), entries });
  const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `mivoa-${  format(now, 'yyyy-MM-dd-HHmmss')  }.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseBackup(text: string): z.infer<typeof archive> {
  return archive.parse(JSON.parse(text));
}

export function missingEntries(entries: Entry[], existing: Entry[]): Entry[] {
  const ids = new Set(existing.map(entry => entry.id));
  return entries.filter(entry => !ids.has(entry.id));
}
