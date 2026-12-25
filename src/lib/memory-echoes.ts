import { creativeTopics, distinctActivities, terms, type MemoryHit } from './memory-search';

const GENERIC_TERMS = new Set([
  'aimerais', 'avant', 'chaque', 'depuis', 'journee', 'maintenant', 'quelque',
  'before', 'evening', 'morning', 'something', 'tomorrow', 'yesterday',
]);

function rankConnection(first: MemoryHit, second: MemoryHit): number {
  if (first.entry.id === second.entry.id || first.passage.trim() === second.passage.trim()) return 0;
  if (first.entry.linkedEntryIds?.includes(second.entry.id)
    || second.entry.linkedEntryIds?.includes(first.entry.id)) return Number.POSITIVE_INFINITY;

  const firstTerms = terms(first.passage);
  const secondTerms = terms(second.passage);
  const shared = Array.from(secondTerms)
    .filter(word => word.length >= 4 && firstTerms.has(word) && !GENERIC_TERMS.has(word));
  if (distinctActivities(firstTerms, secondTerms)) return 0;
  if (shared.some(word => creativeTopics.has(word))) return shared.length;
  if (shared.length < 2 && !shared.some(word => word.length >= 8)) return 0;
  return shared.length;
}

export function memoryEchoes(hits: MemoryHit[], lang: 'fr' | 'en'): string {
  const selected = hits.filter(({ entry, passage }) =>
    !entry.isDraft && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && passage.trim());
  const pairs = selected.flatMap((first, index) =>
    selected.slice(index + 1).map(second => ({
      dates: [first.entry.date, second.entry.date].sort(),
      strength: rankConnection(first, second),
    })));
  const best = pairs.sort((a, b) => b.strength - a.strength)[0];
  if (!best?.strength) return '';

  const [earlier, later] = best.dates;
  const dates = earlier === later ? earlier : best.dates.join(lang === 'fr' ? ' et ' : ' and ');
  return lang === 'fr'
    ? `Si les extraits (${dates}) éclairent la question, propose un rapprochement concret comme hypothèse. Invite la personne à le nuancer. Appuie toute comparaison sur un détail effectivement cité. Évite tout diagnostic ou lien de causalité.`
    : `If the excerpts (${dates}) help answer the question, suggest one concrete connection tentatively. Invite the person to refine it. Ground comparisons in quoted details. Avoid diagnoses or claims of causation.`;
}
