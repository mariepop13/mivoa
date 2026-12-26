import { similarity } from './memory-vectors';
import { timeWindow } from './memory-timeline';
import type { Entry } from '@/repositories/types';

export interface MemoryHit {
  entry: Entry;
  passage: string;
  score: number;
}

const MAX_HITS = 3;
const MAX_PASSAGE = 320;
const MAX_QUERY_WORDS = 32;
const stopWords = new Set((
  'avec dans pour sans par les des une mon ton son mes tes ses nos vos leur nous vous ils elles elle lui aux sur entre ' +
  'cette ces qui que quoi quelles quelle quel quels quand comme chez pourquoi comment est suis sont ete etais ai avoir ' +
  'fait fais faire avais avait vais aller etre plus pas rien tout tous mais aussi tres peu trop aujourd hui hier demain ' +
  'alors deja encore toujours jamais peut veux aimerais voudrais besoin sens vraiment pense parler parle bonjour salut ' +
  'aide merci peux pourrais dis dire rappelle souviens fois dernier derniere soir matin jour temps journal truc chose perdu reprendre essayer cela juste moment bien meme voici ' +
  'the for and but are was were have has had you your our she his her its they their can could would should how why ' +
  'what when where which who that this those there about lost again with without not today yesterday tomorrow hello thanks ' +
  'just like really want need feel think help tell remember more some all get been now still always never time day'
).split(' '));

// Small, explicit families avoid substring matches (e.g. "art" in "depart").
const families = [
  'peinture peindre peint peins peignais peignant peintre aquarelle pinceau pinceaux paint painted painting painter watercolor watercolour',
  'velo bicyclette cyclisme bicycle bike cycling',
  'dessin dessiner dessinait sketch sketching drawing draw',
  'musique music musicien musicienne',
  'course courir courais couru jogging running runner',
  'jardin jardinage jardiner garden gardening',
  'ecriture ecrire ecris ecrit ecrivais writing write wrote written',
  'lecture livre lire reading book',
  'sommeil dormir dors dormi insomnie sleep sleeping insomnia',
  'travail travailler boulot work working job',
  'voyage voyager voyageais travel travelling traveling',
  'motivation motive motivee motivated',
];
const forms = new Map(families.flatMap(group => {
  const words = group.split(' ');
  return words.map(word => [word, words[0]] as const);
}));

const activityTopics = new Set(['peinture', 'dessin', 'musique', 'ecriture', 'velo', 'course',
  'jardin', 'lecture', 'sommeil', 'travail', 'voyage']);
export const creativeTopics: ReadonlySet<string> = new Set(['peinture', 'dessin', 'musique', 'ecriture']);

export function distinctActivities(first: ReadonlySet<string>, second: ReadonlySet<string>): boolean {
  const activities = [...first].filter(word => activityTopics.has(word));
  return activities.length > 0 && [...second].some(word => activityTopics.has(word))
    && !activities.some(word => second.has(word));
}

export function specificActivities(words: string[]): string[] {
  return words.filter(word => activityTopics.has(word));
}

function term(word: string): string {
  const folded = word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  if (folded.length < 3 || stopWords.has(folded)) return '';
  const singular = folded.length > 4 ? folded.replace(/([^s])s$/, '$1') : folded;
  return forms.get(folded) ?? forms.get(singular) ?? singular;
}

export function terms(text: string): Set<string> {
  return new Set((text.match(/[\p{L}\p{M}]+/gu) ?? []).map(term).filter(Boolean));
}

function overlap(text: string, query: Set<string>): number {
  let count = 0;
  for (const word of terms(text)) if (query.has(word)) count++;
  return count;
}

function clip(line: string, start: number, end: number): string {
  let excerpt = line.slice(start, end);
  if (start && !/\s/u.test(line[start - 1])) excerpt = excerpt.replace(/^\S*/u, '');
  if (end < line.length && !/\s/u.test(line[end])) excerpt = excerpt.replace(/\S*$/u, '');
  return excerpt.trim();
}

// Split long sentences on word boundaries, keeping a window around each match.
function* passages(content: string, query: Set<string>): Generator<string> {
  for (const sentence of content.split(/[\r\n]+|(?<=[.!?])\s+/u)) {
    const line = sentence.trim();
    if (!line) continue;
    if (line.length <= MAX_PASSAGE) {
      yield line;
      continue;
    }
    let covered = 0;
    for (const match of line.matchAll(/[\p{L}\p{M}]+/gu)) {
      if (match.index + match[0].length <= covered || !query.has(term(match[0]))) continue;
      const start = Math.max(0, match.index - MAX_PASSAGE / 2);
      covered = Math.min(line.length, start + MAX_PASSAGE);
      yield clip(line, start, covered);
    }
  }
}

function findHit(entry: Entry, query: Set<string>): MemoryHit | null {
  if (entry.isDraft || !entry.content?.trim()) return null;
  const labels = [entry.title, ...(entry.themes ?? []), ...(entry.characters ?? []), ...(entry.places ?? [])];
  const metadataScore = overlap(labels.join(' '), query);
  let passage = '';
  let matches = 0;
  for (const part of passages(entry.content, query)) {
    const count = overlap(part, query);
    if (count > matches) {
      matches = count;
      passage = part;
    }
  }
  if (!matches) return null;
  return { entry, passage, score: matches * 3 + Math.min(metadataScore, 2) };
}

import type { ConceptState } from './memory-index';

export function searchMemory(entries: Entry[], query: string, records: ConceptState['records'] = [], vector?: string): MemoryHit[] {
  const keywords = new Set([...terms(query)].slice(0, MAX_QUERY_WORDS));
  const range = timeWindow(query);
  if (range) {
    for (const key of ['semaine', 'derniere', 'passee', 'last', 'week', 'mois', 'six', 'month', 'ago', 'raconte', 'passe', 'dit']) keywords.delete(key);
  }
  if (!keywords.size && !range && !vector) return [];
  const hits: MemoryHit[] = [];
  const index = new Map(records.map(row => [row.id, row]));
  for (const entry of entries) {
    if (entry.isDraft || !entry.content?.trim()) continue;
    if (range && (entry.date < range[0] || entry.date > range[1])) continue;
    let hit = findHit(entry, keywords);
    if (!hit && range && !keywords.size) {
      hit = { entry, passage: entry.content.slice(0, MAX_PASSAGE), score: 1 };
    }
    const row = index.get(entry.id);
    if (!entry.isDraft && row?.version === entry.updatedAt) {
      for (const part of row.parts) {
        const matched = [...terms(part.tags.join(' '))].filter(word => keywords.has(word));
        const semantic = vector && part.vector ? similarity(vector, part.vector) : 0;
        const lexical = matched.length > 1 || (matched[0]?.length ?? 0) >= 5;
        if (!lexical && semantic < 0.43) continue;
        const passage = entry.content.slice(part.start, part.start + part.length);
        const score = Math.max(0, semantic) * 6 + matched.length * 2 + overlap(passage, keywords) * 3;
        if (passage && score > (hit?.score ?? 0)) hit = { entry, passage, score };
      }
    }
    if (hit) hits.push(hit);
  }
  return hits.sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date)
    || a.entry.id.localeCompare(b.entry.id)).slice(0, MAX_HITS);
}
