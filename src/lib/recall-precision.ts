import { splitSource } from './memory-index';
import { searchMemory, terms } from './memory-search';
import type { Entry } from '../repositories/types';

const concepts = [
  ['automobile', /\b(?:automobile|voiture)\b/],
  ['allegorique', /\ballegorique\b/],
  ['blinde', /\bblinde\b/],
  ['refrigerateur', /\b(?:refrigerateur|frigo)\b/],
  ['chaussures', /\b(?:chaussures?|souliers?)\b/],
  ['dejeuner', /\b(?:dejeuner|repas du matin)\b/],
  ['telephone', /\b(?:telephone|cellulaire|cell)\b/],
  ['bavardage', /\b(?:jaser|jase|jasette|bavarder|bavardage)\b/],
  ['engagement', /\b(?:rendez vous|engagement)\b/],
  ['pluie', /\b(?:averse|pluie|ondee)\b/],
  ['manteau', /\b(?:manteau|paletot)\b/],
  ['epicerie', /\b(?:epicerie|supermarche)\b/],
] as const;
const vehicle = new Set<string>(['automobile', 'allegorique', 'blinde']);

function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

function resolve(text: string): string {
  return fold(text).replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(?:(?:mon|le|un) )?char (allegorique|(?:de combat|d assaut))\b/g,
      (_phrase, qualifier: string) => qualifier === 'allegorique' ? 'allegorique' : 'blinde')
    .replace(/\b(?:mon|le) char\b/g, 'automobile');
}

function aliases(text: string): string[] {
  const resolved = resolve(text);
  return concepts.filter(([, pattern]) => pattern.test(resolved)).map(([concept]) => concept);
}

type Records = NonNullable<Parameters<typeof searchMemory>[2]>;

export function indexPrecision(entries: Entry[]): Records {
  return entries.map(entry => ({
    id: entry.id, version: entry.updatedAt,
    parts: splitSource(entry.content).flatMap(({start, text}) => {
      const tags = aliases(text);
      return tags.length ? [{start, length: text.length, tags}] : [];
    }),
  }));
}

export function focus(query: string): { positive: string; negative: string } | undefined {
  const normalized = query.normalize('NFC').replace(/[’‘]/g, "'").trim();
  // Scope matching and slicing use the same string, including for decomposed accents.
  if (/^(?:laisse(?:r|z)? faire\b|n[' ]en parle pas\b|(?:je )?(?:ne )?(?:demande rien|veux pas en parler)\b)/i.test(normalized)) {
    return undefined;
  }
  const marker = /(?:[,;]\s*(?:(?:et|mais)\s+)?|\b(?:et|mais)\s+)(?:surtout\s+)?pas\s+(?!seulement\b)|\s+plut[oô]t que\s+/i;
  const contrast = marker.exec(normalized);
  if (!contrast) return { positive: normalized, negative: '' };
  return {
    positive: normalized.slice(0, contrast.index),
    negative: normalized.slice(contrast.index + contrast[0].length),
  };
}

function relevant(passage: string, positive: string, negative: string): boolean {
  const positiveAliases = aliases(positive);
  const passageAliases = aliases(passage);
  const senses = positiveAliases.filter(tag => vehicle.has(tag));
  const passageSenses = passageAliases.filter(tag => vehicle.has(tag));
  if (senses.length && passageSenses.length && !senses.some(tag => passageSenses.includes(tag))) return false;

  const queryTerms = terms(resolve(positive));
  const passageTerms = terms(resolve(passage));
  const shared = [...queryTerms].filter(term => passageTerms.has(term));
  const aligned = positiveAliases.some(tag => passageAliases.includes(tag));
  const disallowedAliases = aliases(negative).filter(tag => !positiveAliases.includes(tag));
  const disallowedTerms = [...terms(resolve(negative))].filter(term => !queryTerms.has(term));
  const mentionsExcluded = disallowedAliases.some(tag => passageAliases.includes(tag)) ||
    disallowedTerms.some(term => passageTerms.has(term));
  if (mentionsExcluded) return false;
  const minimumLength = negative ? 4 : 7;
  return aligned || shared.length >= 2 || shared.some(term => term.length >= minimumLength);
}

// Only split a single coordination between two overt subjects with a finite auxiliary.
const subject = /(?:les?\s+|la\s+|l[’']|un(?:e)?\s+|des\s+|(?:mon|ma|mes|son|sa|ses)\s+)/.source;
const predicate = /(?:[\p{L}\p{M}-]+\s+){1,4}(?:ne\s+|n[’'])?(?:a|ont|avait|avaient|est|sont|était|étaient)\b/u.source;
const independent = new RegExp('^' + subject + predicate, 'iu');
const coordination = new RegExp(/\s*,?\s+et\s+/.source + '(?=' + subject + ')', 'giu');

function safePassage(sentence: string, positive: string, negative: string): string | undefined {
  if (relevant(sentence, positive, negative)) return sentence;
  const pieces = sentence.split(coordination);
  if (pieces.length !== 2 || !pieces.every(piece => independent.test(piece.trim()))) return undefined;
  return pieces.map(piece => piece.trim()).find(piece => relevant(piece, positive, negative));
}

export function searchPrecision(entries: Entry[], query: string, records: Records): ReturnType<typeof searchMemory> {
  const scope = focus(query);
  if (!scope) return [];
  const { positive, negative } = scope;
  // Rewrite only vehicle names. Dates and other punctuation still reach the normal date filter.
  const searchQuery = positive
    .replace(/\b(?:(?:mon|le|un) )?char (all[ée]gorique|(?:de combat|d[' ]assaut))\b/gi,
      (_phrase, qualifier: string) => fold(qualifier) === 'allegorique' ? 'allegorique' : 'blinde')
    .replace(/\b(?:mon|le) char\b/gi, 'automobile');
  const candidates = entries.filter(entry => negative
    ? splitSource(entry.content).some(({text}) => safePassage(text, positive, negative))
    : relevant(entry.content, positive, negative));
  return searchMemory(candidates, [searchQuery, ...aliases(positive)].join(' '), records).flatMap(hit => {
    if (relevant(hit.passage, positive, negative)) return [hit];
    if (!negative) return [];
    // A returned excerpt must be verbatim and must not contain the rejected subject.
    for (const {text} of splitSource(hit.passage)) {
      const passage = safePassage(text, positive, negative);
      if (passage) return [{...hit, passage}];
    }
    return [];
  });
}
