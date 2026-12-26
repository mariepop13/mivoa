import type { MemoryHit } from './memory-search';

function day(now: Date, offset: number, months = 0): string {
  const d = new Date(now.getFullYear(), now.getMonth() + months, now.getDate() + offset, 12);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

export function timeWindow(query: string, now = new Date()): [string, string] | undefined {
  const q = query.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const date = q.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (date) return [date, date];
  if (/\b(hier|yesterday)\b/.test(q)) return [day(now, -1), day(now, -1)];
  if (/\b(aujourd.hui|today)\b/.test(q)) return [day(now, 0), day(now, 0)];
  if (/semaine (derniere|passee)|last week/.test(q)) {
    const monday = 1 - (now.getDay() || 7);
    return [day(now, monday - 7), day(now, monday - 1)];
  }
  const months = q.match(/il y a (\d{1,2}|six|un) mois|(\d{1,2}|six|one) months? ago/);
  if (months || /mois dernier|last month/.test(q)) {
    const n = months?.[1] ?? months?.[2] ?? '1';
    const count = n === 'six' ? 6 : Number(n) || 1;
    const start = new Date(now.getFullYear(), now.getMonth() - count, 1);
    return [day(start, 0), day(start, -1, 1)];
  }
}

export function timeline(hits: MemoryHit[], lang: 'fr' | 'en'): string {
  const mentions = new Map<string, Set<string>>();
  for (const { entry, passage } of hits) {
    const names = [...(entry.characters ?? []), ...Array.from(passage.matchAll(
      /(?:avec|chez|with|from|amie?|friend|soeur|sœur|frère|sister|brother)\s+(\p{Lu}\p{L}{1,30})/gu), m => m[1])];
    for (const name of names) {
      if (!name || !passage.includes(name)) continue;
      const dates = mentions.get(name) ?? new Set();
      dates.add(entry.date);
      mentions.set(name, dates);
    }
  }
  const repeated = [...mentions].filter(([, dates]) => dates.size > 1).map(([name]) => name);
  const fr = lang === 'fr';
  const guidance = fr
    ? 'Compare les faits datés pertinents. Privilégie les mises à jour récentes. Signale les tendances seulement sur plusieurs dates et distingue les personnes homonymes. Ne déduis pas une relation sans preuve.'
    : 'Compare relevant dated evidence. Prefer recent updates. Report patterns only across distinct dates. Do not conflate namesakes or infer relationships.';
  if (new Set(hits.map(h => h.entry.date)).size < 2) return '';
  return repeated.length ? guidance + (fr ? ' Noms répétés ' : ' Repeated names ') + JSON.stringify(repeated) : guidance;
}
