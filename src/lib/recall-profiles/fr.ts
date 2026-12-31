import type { RecallProfile } from './types';

const concepts = [
  ['car', 'automobile', /\b(?:automobile|voiture)\b/],
  ['parade-float', 'allegorique', /\ballegorique\b/],
  ['armored-vehicle', 'blinde', /\bblinde\b/],
  ['refrigerator', 'refrigerateur', /\b(?:refrigerateur|frigo)\b/],
  ['footwear', 'chaussures', /\b(?:chaussures?|souliers?)\b/],
  ['breakfast', 'dejeuner', /\b(?:dejeuner|repas du matin)\b/],
  ['phone', 'telephone', /\b(?:telephone|cellulaire|cell)\b/],
  ['conversation', 'bavardage', /\b(?:jaser|jase|jasette|bavarder|bavardage)\b/],
  ['appointment', 'engagement', /\b(?:rendez vous|engagement)\b/],
  ['rain', 'pluie', /\b(?:averse|pluie|ondee)\b/],
  ['coat', 'manteau', /\b(?:manteau|paletot)\b/],
  ['grocery-store', 'epicerie', /\b(?:epicerie|supermarche)\b/],
] as const;

const subject = /(?:les?\s+|la\s+|l[’']|un(?:e)?\s+|des\s+|(?:mon|ma|mes|son|sa|ses)\s+)/.source;
const predicate = /(?:[\p{L}\p{M}-]+\s+){1,4}(?:ne\s+|n[’'])?(?:a|ont|avait|avaient|est|sont|était|étaient)\b/u.source;
const independent = new RegExp('^' + subject + predicate, 'iu');
const coordination = new RegExp(/\s*,?\s+et\s+/.source + '(?=' + subject + ')', 'giu');

export const frenchRecall: RecallProfile = {
  concepts,
  optOut: /^(?:laisse(?:r|z)? faire\b|n[' ]en parle pas\b|(?:je )?(?:ne )?(?:demande rien|veux pas en parler)\b)/i,
  contrast: /(?:[,;]\s*(?:(?:et|mais)\s+)?|\b(?:et|mais)\s+)(?:surtout\s+)?pas\s+(?!seulement\b)|\s+plut[oô]t que\s+/i,
  independentClause: independent,
  coordination,
  rewriteTokens: (text) => text
    .replace(/\b(?:(?:mon|le|un) )?char (allegorique|(?:de combat|d assaut))\b/g,
      (_phrase, qualifier: string) => qualifier === 'allegorique' ? 'allegorique' : 'blinde')
    .replace(/\b(?:mon|le) char\b/g, 'automobile'),
  rewriteSearch: (text) => text
    .replace(/\b(?:(?:mon|le|un) )?char (all[ée]gorique|(?:de combat|d[' ]assaut))\b/gi,
      (_phrase, qualifier: string) => /^all[ée]gorique$/i.test(qualifier) ? 'allegorique' : 'blinde')
    .replace(/\b(?:mon|le) char\b/gi, 'automobile'),
};
