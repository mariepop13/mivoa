import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalStorageBackend } from '@/repositories/local-storage-backend';
import { watchAnalysis } from '../memory-analysis';
import { readIndex, storeIndex } from '../memory-index';
import { saveMemorySettings, recall } from '../local-memory';

import { setLimit } from '../memory-budget';
import { vectorModel, usage } from '../memory-vectors';
import { timeWindow, timeline } from '../memory-timeline';

const backend = new LocalStorageBackend();
const item = (id: string) => ({ id, date: '2024-01-01', createdAt: '2024-01-01', updatedAt: '2024-01-01',
  content: 'Les rencontres me coûtent beaucoup.' });
const grant = () => storeIndex({ ...readIndex(), failed: false, batch: 'test', model: vectorModel, automatic: true });
const fake = vi.fn(async () => Response.json({ data: [{ index: 0, embedding: Array(256).fill(1) }], usage: { cost: 0.001 } }));
let stop: (() => void) | undefined;

describe('Hybrid memory safeguards', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 12));
    vi.stubGlobal('fetch', fake);
    vi.stubGlobal('navigator', { locks: { request: (_name: string, fn: () => Promise<void>) => fn() } });
    await backend.updateSettings({ openRouterApiKey: 'synthetic' });
    localStorage.setItem('mivoa:local:entries:v1', JSON.stringify(Object.fromEntries(
      Array.from('abcdefghijklmnopqrstuv', id => [id, item(id)]))));
    stop = watchAnalysis(backend);
  });
  afterEach(() => {
    stop?.();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fake.mockClear();
    localStorage.clear();
  });
  it('requires consent, caps dispatches and does not reindex unchanged entries', async () => {
    await vi.advanceTimersByTimeAsync(3000);
    expect(fake).not.toHaveBeenCalled();
    setLimit(20);
    grant();
    await vi.advanceTimersByTimeAsync(50000);
    expect(fake).toHaveBeenCalledTimes(20);
    expect(usage().spent).toBe(20);
    expect(readIndex().records).toHaveLength(20);
    expect((await recall(backend, 'épuisement', [], null, 'fr'))).toBeUndefined();
    vi.setSystemTime(new Date(Date.now() + 86400000));
    await vi.advanceTimersByTimeAsync(35000);
    expect(fake).toHaveBeenCalledTimes(22);
    expect((await recall(backend, 'épuisement', [], null, 'fr'))?.refs).toHaveLength(3);
    await backend.signOut();
    expect(readIndex().automatic).toBe(false);
  });
  it('keeps legacy grants inactive', async () => {
    localStorage.setItem('mivoa:local:concepts:v1', JSON.stringify({
      records: [], model: 'legacy', remaining: 5, batch: 'old', failed: false,
    }));
    await vi.advanceTimersByTimeAsync(9000);
    expect(fake).not.toHaveBeenCalled();
  });
  it('uses calendar boundaries and recognizes people across dates', () => {
    const now = new Date(2026, 0, 1, 12);
    expect(timeWindow('hier', now)).toEqual(['2025-12-31', '2025-12-31']);
    expect(timeWindow('la semaine dernière', now)).toEqual(['2025-12-22', '2025-12-28']);
    expect(timeWindow('il y a six mois', now)).toEqual(['2025-07-01', '2025-07-31']);
    const hits = ['2024-01-01', '2025-01-01'].map(date => ({
      entry: { ...item(date), date }, passage: 'Marche avec Zoé.', score: 4,
    }));
    expect(timeline(hits, 'fr')).toContain('Zoé');
  });
  it('interrupts a batch on invalid references instead of guessing a passage', async () => {
    fake.mockResolvedValueOnce(Response.json({ choices: [{ message: { content:
      JSON.stringify({ items: [{ part: 99, tags: ['test'] }] }) } }] }));
    grant();
    await vi.advanceTimersByTimeAsync(16000);
    expect(fake).toHaveBeenCalledTimes(1);
    expect(readIndex()).toMatchObject({ failed: true, automatic: false, records: [] });
  });
  it('does not retry a failed request or resume after a pause', async () => {
    fake.mockRejectedValueOnce(new Error('offline'));
    grant();
    await vi.advanceTimersByTimeAsync(15000);
    expect(readIndex().failed).toBe(true);
    grant();
    saveMemorySettings({ enabled: false, excluded: [] });
    saveMemorySettings({ enabled: true, excluded: [] });
    await vi.advanceTimersByTimeAsync(10000);
    expect(fake).toHaveBeenCalledTimes(1);
  });
});
