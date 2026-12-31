import type { Entry } from '@/repositories/types';
import type { ConceptState } from './memory-index';
import { creativeTopics, distinctActivities, searchMemory, specificActivities, terms, type MemoryHit } from './memory-search';
import { timeWindow } from './memory-timeline';
import { similarity } from './memory-vectors';

type Records = ConceptState['records'];
const MAX_PASSAGE = 320;
const MIN_SIMILARITY = 0.72;
const progress = /^(progress\w*|evolu\w*|chang\w*|avance\w*|amelior\w*|improv\w*|cheminement|parcours|progre\w*|tendance\w*|growth|journey|milestones?)$/;
const common = new Set((
  'depuis avant apres chaque autre entre toujours maintenant journee matin semaine mois annee dernier premiere premier debut ' +
  'chose quelque alors enfin encore vraiment beaucoup parfois souvent plutot jamais meilleur nouvelle nouveau ' +
  'envie pouvoir prendre pense trouve decide reussi reste commence continuer petit petite heure minute quinze aujourdhui ' +
  'early every first before after beginning started start better week month year morning evening something everything ' +
  'really think going went doing feel feeling today lately made little different writeup without yesterday test projet project personnel personnelle personal'
).split(' '));

function topics(text: string): string[] {
  return [...terms(text)].filter(word => word.length >= 4 && !common.has(word) && !progress.test(word));
}

function chronological(a: Entry, b: Entry): number {
  return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
}

function describeEntries(entries: Entry[], records: Records) {
  const index = new Map(records.map(row => [row.id, row]));
  return entries.filter(e => !e.isDraft && e.content?.trim()).sort(chronological).map(entry => {
    const row = index.get(entry.id);
    const parts = row?.version === entry.updatedAt
      ? row.parts.filter(p => p.length > 0 && p.start + p.length <= entry.content.length) : [];
    const labels = [entry.title, ...(entry.themes ?? []), ...parts.flatMap(p => p.tags)].join(' ');
    const words = new Set(topics(entry.content));
    const tags = new Set(topics(labels));
    for (const tag of tags) words.add(tag);
    return { entry, words, tags, parts };
  });
}

type Note = ReturnType<typeof describeEntries>[number];

function linked(a: Note, b: Note): boolean {
  return Boolean(a.entry.linkedEntryIds?.includes(b.entry.id) || b.entry.linkedEntryIds?.includes(a.entry.id));
}

function relatedPart(a: Note, b: Note) {
  return b.parts.find(part => part.vector && a.parts.some(other =>
    other.vector && similarity(other.vector, part.vector!) >= MIN_SIMILARITY));
}

function sharedTopics(a: Note, b: Note): string[] {
  const shared = [...a.words].filter(word => b.words.has(word));
  if (distinctActivities(a.words, b.words)) return [];
  const distinctive = shared.some(word => word.length >= 6 || a.tags.has(word) || b.tags.has(word));
  return shared.length > 1 || distinctive ? shared : [];
}

export function buildThreads(entries: Entry[], records: Records = []): Entry[][] {
  const notes = describeEntries(entries, records);
  const groups: Entry[][] = [];
  const assigned = new Set<string>();
  // Each note must match the anchor directly. A multi-topic bridge must not merge unrelated threads.
  for (const anchor of notes) {
    if (assigned.has(anchor.entry.id)) continue;
    const group = notes.filter(note => note !== anchor && !assigned.has(note.entry.id)
      && (linked(anchor, note) || sharedTopics(anchor, note).length || relatedPart(anchor, note)));
    if (!group.length) continue;
    group.push(anchor);
    for (const note of group) assigned.add(note.entry.id);
    groups.push(group.map(note => note.entry).sort(chronological));
  }
  return groups.sort((a, b) => chronological(b[b.length - 1], a[a.length - 1]));
}

function expandHit(anchor: Note, candidate: Note, subjects: string[], records: Records): MemoryHit | undefined {
  const { entry } = candidate;
  const shared = sharedTopics(anchor, candidate);
  const relevant = subjects.filter(word => anchor.words.has(word) && candidate.words.has(word));
  const activities = specificActivities(subjects);
  const ambiguous = relevant.length === 1 && activities.length > 0
    && !activities.some(word => candidate.words.has(word));
  if (relevant.length && !ambiguous) {
    const [hit] = searchMemory([entry], relevant.join(' '), records);
    if (hit) return hit;
  }
  const part = ambiguous && distinctActivities(anchor.words, candidate.words)
    ? undefined : relatedPart(anchor, candidate);
  if (part) return { entry, passage: entry.content.slice(part.start, part.start + part.length), score: 2 };
  if (!linked(anchor, candidate)) return undefined;
  const [match] = searchMemory([entry], shared.join(' '), records);
  return match ?? { entry, passage: entry.content.trim().slice(0, MAX_PASSAGE), score: 1 };
}

function projectMilestones(entries: Entry[], records: Records, creative: boolean): MemoryHit[] {
  const phases = [
    /\b(veux|souhaite|aimerais|objectif|envie|want|hope|goal|intend)\b/,
    /\b(decide|prevu|planifie|organise|programme|decided|planned|scheduled)\b/,
    /\b(enfin|reussi|termine|acheve|accompli|finished|finally|completed|managed)\b/,
  ];
  const projects: MemoryHit[][] = [];
  for (const group of buildThreads(entries, records)) {
    if (creative && !group.every(entry => [...terms(entry.content)].some(word => creativeTopics.has(word)))) continue;
    const steps: MemoryHit[] = [];
    for (const entry of group) {
      if (entry.date === steps.at(-1)?.entry.date) continue;
      const passage = entry.content.split(/[\r\n]+|(?<=[.!?])\s+/u).find(sentence =>
        phases[steps.length].test(sentence.slice(0, MAX_PASSAGE).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')));
      if (!passage) continue;
      steps.push({ entry, passage: passage.slice(0, MAX_PASSAGE), score: 1 });
      if (steps.length === phases.length) break;
    }
    if (steps.length === phases.length) projects.push(steps);
  }
  return projects.length === 1 ? projects[0] : [];
}

function milestones(matches: MemoryHit[], seed: MemoryHit): MemoryHit[] {
  if (matches.length <= 3) return matches;
  const middle = matches.slice(1, -1);
  const best = middle.includes(seed) ? seed : middle.sort((a, b) => b.score - a.score)[0];
  return [matches[0], best, matches[matches.length - 1]];
}

export function isProgressRecall(query: string): boolean {
  return [...terms(query)].some(word => progress.test(word)) && !timeWindow(query);
}

export function expandProgress(hits: MemoryHit[], entries: Entry[], query: string, records: Records): MemoryHit[] {
  if (!isProgressRecall(query)) return hits.slice(0, 3);
  const broadCreative = new Set(['creatif', 'creative', 'creativite', 'creativity', 'artistic', 'artistique']);
  const queryTopics = topics(query);
  const creative = queryTopics.some(topic => broadCreative.has(topic));
  const subjects = queryTopics.filter(topic => !broadCreative.has(topic));
  const activities = specificActivities(subjects);
  if (!subjects.length) {
    const project = projectMilestones(entries, records, creative);
    if (project.length) return project;
  }
  const notes = describeEntries(entries, records);
  const byId = new Map(notes.map(note => [note.entry.id, note]));
  const seed = hits.find(hit => {
    const note = byId.get(hit.entry.id);
    return note && note.entry.updatedAt === hit.entry.updatedAt && (activities.length ? activities : subjects).some(word => note.words.has(word))
      && note.entry.content.includes(hit.passage);
  });
  if (!seed) {
    return hits.filter(hit => {
      const note = byId.get(hit.entry.id);
      return note?.entry.updatedAt === hit.entry.updatedAt && note.parts.some(part => part.vector
        && note.entry.content.slice(part.start, part.start + part.length) === hit.passage);
    }).slice(0, 3);
  }
  const anchor = byId.get(seed.entry.id)!;
  const matches: MemoryHit[] = [];
  for (const note of notes) {
    const hit = note === anchor ? seed : expandHit(anchor, note, subjects, records);
    if (hit) matches.push(hit);
  }
  return milestones(matches, seed);
}
