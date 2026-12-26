import { LocalStorageBackend } from '@/repositories/local-storage-backend';
import type { StorageBackend } from '@/repositories/storage-backend';
import { readMemorySettings, watchMemory } from './local-memory';
import { eligible, observeIndex, readIndex, splitSource, storeIndex } from './memory-index';
import { embed, vectorModel } from './memory-vectors';

function available(backend: LocalStorageBackend) {
  const blocked = new Set(readMemorySettings().excluded);
  return backend.memoryEntries().filter(e => eligible(e, blocked));
}

function refresh(backend: LocalStorageBackend) {
  const state = readIndex();
  const entries = available(backend);
  const live = new Map(entries.map(e => [e.id, e.updatedAt]));
  const records = state.records.filter(row => live.get(row.id) === row.version);
  const settings = backend.memorySettings();
  const allowed = readMemorySettings().enabled && settings?.openRouterApiKey?.trim()
    && state.model === vectorModel && state.automatic;
  if (records.length !== state.records.length || (!allowed && state.batch)) {
    storeIndex({ ...state, records, ...(!allowed ? { automatic: false, batch: '' } : {}) });
  }
  const done = new Set(records.filter(row => row.parts.some(p => p.vector)).map(row => row.id));
  return allowed && state.batch ? entries.filter(e => !done.has(e.id))
    .sort((a, b) => b.date.localeCompare(a.date))[0] : undefined;
}


async function analyze(backend: LocalStorageBackend) {
  const entry = refresh(backend);
  const state = readIndex();
  const key = backend.memorySettings()?.openRouterApiKey;
  if (!entry || !key || !state.batch || !state.automatic) return;
  const source = splitSource(entry.content).slice(0, 32);
  try {
    if (!source.length) throw new Error('Empty source');
    const vectors = await embed(source.map(p => p.text), key, () =>
      readIndex().batch === state.batch && readMemorySettings().enabled &&
      backend.memorySettings()?.openRouterApiKey === key &&
      available(backend).some(e => e.id === entry.id && e.content === entry.content));
    if (!vectors) return;
    const record = {
      id: entry.id, version: entry.updatedAt,
      parts: source.map((p, i) => ({ start: p.start, length: p.text.length, tags: [] as string[], vector: vectors[i] })),
    };
    refresh(backend);
    const current = readIndex();
    if (current.batch !== state.batch || backend.memorySettings()?.openRouterApiKey !== key) return;
    if (available(backend).some(e => e.id === entry.id && e.updatedAt === entry.updatedAt && e.content === entry.content)) {
      storeIndex({ ...current, records: [...current.records.filter(r => r.id !== entry.id), record] });
    }
  } catch {
    const current = readIndex();
    if (current.batch === state.batch) storeIndex({ ...current, automatic: false, batch: '', failed: true });
  }
}

export function watchAnalysis(backend: StorageBackend) {
  if (!(backend instanceof LocalStorageBackend)) return;
  let timer: ReturnType<typeof setTimeout>;
  let active = true;
  const run = () => {
    if (!active) return;
    if (!navigator.locks) { refresh(backend); return; }
    void navigator.locks.request('mivoa:concepts', async () => {
      if (active) await analyze(backend);
    }).catch(() => { /* Storage unavailable. Never send without a persisted reservation. */ });
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(run, 1800);
  };
  const wake = setInterval(() => {
    if (readIndex().automatic) schedule();
  }, 60000);
  const subscriptions = [watchMemory(schedule), observeIndex(schedule),
    backend.subscribeToAllEntries(schedule), backend.subscribeToSettings(schedule)];
  return () => {
    active = false;
    clearInterval(wake);
    clearTimeout(timer);
    subscriptions.forEach(stop => stop());
  };
}
