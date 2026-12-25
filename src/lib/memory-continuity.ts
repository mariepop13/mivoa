import type { MemoryHit } from './memory-search';

type Language = 'fr' | 'en';

// Only explicit first-person expressions. Never infer a mood from scores or private metadata.
const signals = [
  { fr: 'inquiétude', en: 'worry', words: /\b(?:inquiet(?:e)?|anxi(?:eux|euse)|anxious|worried|nervous|afraid|scared)\b|\bj ai peur\b/ },
  { fr: 'stress', en: 'stress', words: /\b(?:stresse(?:e)?|deborde(?:e)?|stressed|overwhelmed)\b/ },
  { fr: 'tristesse', en: 'sadness', words: /\b(?:triste|sad|heartbroken)\b/ },
  { fr: 'fatigue', en: 'fatigue', words: /\b(?:fatigue(?:e)?|epuise(?:e)?|tired|exhausted)\b/ },
  { fr: 'frustration', en: 'frustration', words: /\b(?:frustre(?:e)?|frustrated|en colere|angry)\b/ },
  { fr: 'découragement', en: 'discouragement', words: /\b(?:decourage(?:e)?|demotive(?:e)?|discouraged|unmotivated)\b|\b(?:j ai (?:encore )?perdu (?:ma|la) motivation|i (?:have )?lost (?:my )?motivation)\b/ },
  { fr: 'motivation', en: 'motivation', words: /\b(?:motive(?:e)?|enthousiaste|motivated|excited)\b/ },
  { fr: 'joie', en: 'joy', words: /\b(?:heureu(?:x|se)|content(?:e)?|joyeu(?:x|se)|happy|glad|joyful)\b/ },
  { fr: 'fierté', en: 'pride', words: /\b(?:fier(?:e)?|proud)\b/ },
  { fr: 'apaisement', en: 'calm or relief', words: /\b(?:calme|apaise(?:e)?|soulage(?:e)?|serein(?:e)?|calm|relieved|peaceful)\b/ },
];

const firstPerson = /\b(?:je (?:suis|me sens|me sentais)|j etais|i (?:am|m|was|feel|felt)) (?:(?:vraiment|tres|encore|si|really|very|still|so) )?(.+)/;
const directStatement = /\b(?:j ai peur|j ai (?:encore )?perdu (?:ma|la) motivation|i (?:have )?lost (?:my )?motivation)\b/;

function mentions(text: string, lang: Language): string[] {
  const normalized = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['\u2019]/g, ' ');
  const labels = new Set<string>();
  for (const clause of normalized.split(/[.!;,\n]|\b(?:mais|but)\b/)) {
    if (clause.includes('?') || /\b(?:not|never|pas|jamais|ne|plus|si je|if i)\b/.test(clause)) continue;
    const direct = directStatement.exec(clause)?.[0];
    const feeling = firstPerson.exec(clause)?.[1];
    const signal = signals.find(({ words }) =>
      words.test(direct ?? '') || words.exec(feeling ?? '')?.index === 0);
    if (signal) labels.add(signal[lang]);
  }
  return [...labels].slice(0, 2);
}

type Point = [string, Set<string>];

function observations(hits: MemoryHit[], query: string, lang: Language): Point[] {
  const dates = new Map<string, Set<string>>();
  for (const { entry: { date }, passage } of hits) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const labels = mentions(passage, lang);
    if (labels.length) dates.set(date, new Set([...(dates.get(date) ?? []), ...labels]));
  }
  if (!dates.size) return [];
  const points = [...dates.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-3);
  const current = mentions(query, lang);
  if (current.length) points.push([lang === 'fr' ? 'message actuel' : 'current message', new Set(current)]);
  return points;
}

function recurringLabels(points: Point[]): string {
  const repeated = new Set<string>();
  const seen = new Set<string>();
  for (const [, labels] of points) {
    for (const label of labels) {
      if (seen.has(label)) repeated.add(label);
      seen.add(label);
    }
  }
  return [...repeated].join(', ');
}

export function emotionalContinuity(hits: MemoryHit[], query: string, lang: Language): string {
  if (!query.trim()) return '';
  const points = observations(hits, query, lang);
  if (points.length < 2) return '';
  const timeline = points.map(([when, labels]) => `${when} (${[...labels].join(', ')})`).join(' → ');
  const pattern = recurringLabels(points);
  if (lang === 'fr') {
    const recurrence = pattern ? ` Mentions répétées de ${pattern}.` : '';
    return `Indices à vérifier dans les extraits et le message : ${timeline}.${recurrence} Si pertinent, demande ce qui a changé ou revient, sans supposer de cause ni poser de diagnostic.`;
  }
  const recurrence = pattern ? ` Repeated mentions of ${pattern}.` : '';
  return `Check these possible cues against the excerpts and message: ${timeline}.${recurrence} If relevant, ask what changed or recurred without inferring a cause or diagnosing.`;
}
