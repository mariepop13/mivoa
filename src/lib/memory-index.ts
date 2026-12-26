import { z } from 'zod';
import type { Entry } from '@/repositories/types';

const KEY = 'mivoa:local:concepts:v1';
const EVENT = 'mivoa:concepts:change';
const tags = z.array(z.string().trim().min(1).max(60)).min(1).max(16);
const position = z.number().int().nonnegative();
const record = z.object({
  id: z.string(), version: z.string(),
  parts: z.array(z.object({ start: position, length: position.max(320), tags: tags.or(z.tuple([])), vector: z.string().optional() })).max(32),
});
const schema = z.object({
  records: z.array(record), automatic: z.boolean().default(false), model: z.string(),
  failed: z.boolean(), batch: z.string(),
});
export type ConceptState = z.infer<typeof schema>;
export const emptyIndex: ConceptState = { records: [], automatic: false, model: '', failed: false, batch: '' };

export function readIndex(): ConceptState {
  try { return schema.parse(JSON.parse(localStorage.getItem(KEY) ?? 'null')); }
  catch { return emptyIndex; }
}

export function storeIndex(state: ConceptState) {
  localStorage.setItem(KEY, JSON.stringify(state));
  window.dispatchEvent(new Event(EVENT));
}

export function observeIndex(notify: () => void) {
  window.addEventListener(EVENT, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener('storage', notify);
  };
}

export function eligible(entry: Entry, blocked: Set<string | null>) {
  return !blocked.has(entry.id) && !entry.isDraft && !!entry.content?.trim()
    && !entry.conversationHistory?.some(m => m.threadSources?.some(s => blocked.has(s.id))
      || m.memoryRefs?.some(r => blocked.has(r.id)));
}

export function splitSource(text: string) {
  const parts: { start: number; text: string }[] = [];
  for (const line of text.slice(0, 3000).matchAll(/[^.!?\n]+[.!?]*/gu)) {
    for (let offset = 0; offset < line[0].length; offset += 320) {
      const raw = line[0].slice(offset, offset + 320);
      if (raw.trim()) parts.push({ start: line.index + offset + raw.length - raw.trimStart().length, text: raw.trim() });
    }
  }
  return parts;
}
