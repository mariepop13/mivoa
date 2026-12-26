import { reserve, recordCost } from './memory-budget';
export { usage } from './memory-budget';
import { z } from 'zod';

export const vectorModel = 'openai/text-embedding-3-small';
const dimensions = 256;
function encode(values: number[]): string {
  const scale = Math.max(...values.map(Math.abs));
  if (!scale) throw new Error('Empty embedding');
  return btoa(String.fromCharCode(...values.map(n => 128 + Math.round(n / scale * 127))));
}

export function similarity(left: string, right: string): number {
  try {
    const a = atob(left);
    const b = atob(right);
    if (a.length !== dimensions || b.length !== dimensions) return 0;
    let dot = 0, aa = 0, bb = 0;
    for (let i = 0; i < dimensions; i++) {
      const x = a.charCodeAt(i) - 128, y = b.charCodeAt(i) - 128;
      dot += x * y;
      aa += x * x;
      bb += y * y;
    }
    return dot / Math.sqrt(aa * bb) || 0;
  } catch { return 0; }
}

export async function embed(input: string[], key: string, authorized: () => boolean): Promise<string[] | null> {
  const reserved = await reserve(authorized);
  if (!reserved || !authorized()) return null;
  const response = await fetch('https://openrouter.ai/api/v1/embeddings', {
    method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + key.trim(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: vectorModel, dimensions, input, encoding_format: 'float' }),
  });
  if (!response.ok) throw new Error('Embedding request failed');
  const raw = await response.json();
  await recordCost(reserved, raw?.usage?.cost);
  const rows = z.array(z.object({
    index: z.number().int(), embedding: z.array(z.number().finite()).length(dimensions),
  })).length(input.length).parse(raw.data);
  return rows.sort((a, b) => a.index - b.index).map((row, i) => {
    if (row.index !== i) throw new Error('Invalid embedding index');
    return encode(row.embedding);
  });
}
