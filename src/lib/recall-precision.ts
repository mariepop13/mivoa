import { splitSource } from './memory-index';
import { searchMemory, terms } from './memory-search';
import type { Entry } from '../repositories/types';

import type { RecallProfile } from './recall-profiles/types';

const vehicle = new Set(['car', 'parade-float', 'armored-vehicle']);

function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function resolve(text: string, profile: RecallProfile): string {
  const tokens = fold(text).replace(/[^a-z0-9]+/g, ' ');
  return profile.rewriteTokens?.(tokens) ?? tokens;
}

function aliases(text: string, profile: RecallProfile) {
  const resolved = resolve(text, profile);
  return profile.concepts.filter(([, , pattern]) => pattern.test(resolved));
}

type Records = NonNullable<Parameters<typeof searchMemory>[2]>;

export function indexPrecision(entries: Entry[], profile: RecallProfile): Records {
  return entries.map(entry => ({
    id: entry.id, version: entry.updatedAt,
    parts: splitSource(entry.content).flatMap(({start, text}) => {
      const tags = aliases(text, profile).map(([, token]) => token);
      return tags.length ? [{start, length: text.length, tags}] : [];
    }),
  }));
}

export function focus(query: string, profile: RecallProfile): { positive: string; negative: string } | undefined {
  const normalized = query.normalize('NFC').replace(/[’‘]/g, "'").trim();
  // Scope matching and slicing use the same string, including for decomposed accents.
  if (profile.optOut.test(normalized)) return undefined;
  const contrast = profile.contrast.exec(normalized);
  if (!contrast) return { positive: normalized, negative: '' };
  return {
    positive: normalized.slice(0, contrast.index),
    negative: normalized.slice(contrast.index + contrast[0].length),
  };
}

function relevant(passage: string, positive: string, negative: string, profile: RecallProfile): boolean {
  const positiveAliases = aliases(positive, profile).map(([id]) => id);
  const passageAliases = aliases(passage, profile).map(([id]) => id);
  const senses = positiveAliases.filter(tag => vehicle.has(tag));
  const passageSenses = passageAliases.filter(tag => vehicle.has(tag));
  if (senses.length && passageSenses.length && !senses.some(tag => passageSenses.includes(tag))) return false;

  const queryTerms = terms(resolve(positive, profile));
  const passageTerms = terms(resolve(passage, profile));
  const shared = [...queryTerms].filter(term => passageTerms.has(term));
  const aligned = positiveAliases.some(tag => passageAliases.includes(tag));
  const disallowedAliases = aliases(negative, profile).map(([id]) => id).filter(tag => !positiveAliases.includes(tag));
  const disallowedTerms = [...terms(resolve(negative, profile))].filter(term => !queryTerms.has(term));
  const mentionsExcluded = disallowedAliases.some(tag => passageAliases.includes(tag)) ||
    disallowedTerms.some(term => passageTerms.has(term));
  if (mentionsExcluded) return false;
  const minimumLength = negative ? 4 : 7;
  return aligned || shared.length >= 2 || shared.some(term => term.length >= minimumLength);
}

function safePassage(sentence: string, positive: string, negative: string, profile: RecallProfile): string | undefined {
  if (relevant(sentence, positive, negative, profile)) return sentence;
  const pieces = sentence.split(profile.coordination);
  if (pieces.length !== 2 || !pieces.every(piece => profile.independentClause.test(piece.trim()))) return undefined;
  return pieces.map(piece => piece.trim()).find(piece => relevant(piece, positive, negative, profile));
}

export function searchPrecision(entries: Entry[], query: string, records: Records, profile: RecallProfile): ReturnType<typeof searchMemory> {
  const scope = focus(query, profile);
  if (!scope) return [];
  const { positive, negative } = scope;
  // Rewrite only vehicle names. Dates and other punctuation still reach the normal date filter.
  const searchQuery = profile.rewriteSearch(positive);
  const candidates = entries.filter(entry => negative
    ? splitSource(entry.content).some(({text}) => safePassage(text, positive, negative, profile))
    : relevant(entry.content, positive, negative, profile));
  return searchMemory(candidates, [searchQuery, ...aliases(positive, profile).map(([, token]) => token)].join(' '), records).flatMap(hit => {
    if (relevant(hit.passage, positive, negative, profile)) return [hit];
    if (!negative) return [];
    // A returned excerpt must be verbatim and must not contain the rejected subject.
    for (const {text} of splitSource(hit.passage)) {
      const passage = safePassage(text, positive, negative, profile);
      if (passage) return [{...hit, passage}];
    }
    return [];
  });
}
