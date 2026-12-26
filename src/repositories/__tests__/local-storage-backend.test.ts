import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LocalStorageBackend } from '../local-storage-backend';

describe('LocalStorageBackend', () => {
  let backend: LocalStorageBackend;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    backend = new LocalStorageBackend();
  });

  it('subscribeToAuthState immediately calls callback with local user', () => {
    const callback = vi.fn();
    const unsub = backend.subscribeToAuthState(callback);
    expect(callback).toHaveBeenCalledWith({
      uid: 'local',
      displayName: 'Local User',
      email: null,
      photoURL: null,
    });
    unsub();
  });

  it('disconnects OpenRouter while preserving the journal and model', async () => {
    await backend.createEntry('saved', { content: 'Keep', date: '2026-01-01' });
    await backend.updateSettings({ openRouterApiKey: 'fake', selectedModel: 'my-model' });
    const notify = vi.fn();
    const unsubscribe = backend.subscribeToSettings(notify);
    await backend.signOut();
    expect(notify).toHaveBeenLastCalledWith({ selectedModel: 'my-model' });
    expect((await backend.getEntries(['saved']))[0].content).toBe('Keep');
    unsubscribe();
  });

  it('preserves pending authorization when another tab changes an unrelated setting', async () => {
    const notify = vi.fn();
    const unsubscribe = backend.subscribeToSettings(notify);
    try {
      sessionStorage.setItem('openrouter_oauth_state', 'pending-state');
      await backend.updateSettings({ selectedModel: 'another-model' });
      window.dispatchEvent(new StorageEvent('storage', { key: 'mivoa:local:settings:v1' }));

      expect(notify).toHaveBeenLastCalledWith({ selectedModel: 'another-model' });
      expect(sessionStorage.getItem('openrouter_oauth_state')).toBe('pending-state');
      expect(localStorage.getItem('mivoa:openrouter:logout-generation')).toBeNull();
    } finally {
      unsubscribe();
    }
  });

  it('invalidates pending authorization when explicitly removing a key that is already absent', async () => {
    sessionStorage.setItem('openrouter_oauth_state', 'pending-state');
    await backend.updateSettings({ openRouterApiKey: undefined });

    expect(sessionStorage.getItem('openrouter_oauth_state')).toBeNull();
    expect(localStorage.getItem('mivoa:openrouter:logout-generation')).toMatch(/^[a-f0-9]{32}$/);
  });

  it('clears stale OAuth data without cancelling a newer login on a delayed logout event', () => {
    const unsubscribe = backend.subscribeToSettings(vi.fn());
    const key = 'mivoa:openrouter:logout-generation';
    try {
      localStorage.setItem(key, 'current');
      sessionStorage.setItem('openrouter_oauth_state', 'old');
      window.dispatchEvent(new StorageEvent('storage', { key }));
      expect(sessionStorage.getItem('openrouter_oauth_state')).toBeNull();

      sessionStorage.setItem('openrouter_oauth_pending_generation', 'current');
      sessionStorage.setItem('openrouter_oauth_state', 'new');
      window.dispatchEvent(new StorageEvent('storage', { key }));
      expect(sessionStorage.getItem('openrouter_oauth_state')).toBe('new');
    } finally {
      unsubscribe();
    }
  });

  it('changes the generation on every sign-out even when no settings exist', async () => {
    await backend.signOut();
    const firstGeneration = localStorage.getItem('mivoa:openrouter:logout-generation');
    await backend.signOut();
    const secondGeneration = localStorage.getItem('mivoa:openrouter:logout-generation');

    expect(firstGeneration).toMatch(/^[a-f0-9]{32}$/);
    expect(secondGeneration).toMatch(/^[a-f0-9]{32}$/);
    expect(secondGeneration).not.toBe(firstGeneration);
  });

  it('createEntry then subscribeToEntriesByDate returns created entry', async () => {
    await backend.createEntry('e1', { content: 'hello', date: '2026-01-01' });

    const entries: import('../types').Entry[] = [];
    const unsub = backend.subscribeToEntriesByDate('2026-01-01', (e) => entries.push(...e));

    expect(entries).toHaveLength(1);
    expect(entries[0].content).toBe('hello');
    unsub();
  });

  it('updateEntry mutates the stored entry', async () => {
    await backend.createEntry('e1', { content: 'original', date: '2026-01-01' });
    await backend.updateEntry('e1', { content: 'updated' });

    const entries: import('../types').Entry[] = [];
    backend.subscribeToEntriesByDate('2026-01-01', (e) => { entries.length = 0; entries.push(...e); });

    expect(entries[0].content).toBe('updated');
  });

  it('deleteEntry removes the entry', async () => {
    await backend.createEntry('e1', { content: 'hello', date: '2026-01-01' });
    await backend.deleteEntry('e1');

    const entries: import('../types').Entry[] = [];
    backend.subscribeToEntriesByDate('2026-01-01', (e) => entries.push(...e));

    expect(entries).toHaveLength(0);
  });

  it('linkEntries creates a bidirectional echo between entries', async () => {
    await backend.createEntry('e1', { content: 'a', date: '2026-01-01' });
    await backend.createEntry('e2', { content: 'b', date: '2026-01-02' });
    await backend.linkEntries('e1', 'e2');

    const e1List: import('../types').Entry[] = [];
    const e2List: import('../types').Entry[] = [];
    const unsubE1 = backend.subscribeToEntry('e1', (e) => { if (e) e1List.push(e); });
    const unsubE2 = backend.subscribeToEntry('e2', (e) => { if (e) e2List.push(e); });

    expect(e1List[0].linkedEntryIds).toContain('e2');
    expect(e2List[0].linkedEntryIds).toContain('e1');
    unsubE1();
    unsubE2();
  });

  it('updateSettings persists and restores settings', async () => {
    await backend.updateSettings({ selectedModel: 'test-model' });

    const settings: (import('../types').Settings | null)[] = [];
    backend.subscribeToSettings((s) => settings.push(s));

    expect(settings[0]?.selectedModel).toBe('test-model');
  });

  it('subscriptions are safe when window is unavailable during server rendering', () => {
    const browserWindow = globalThis.window;
    vi.stubGlobal('window', undefined);

    try {
      const settings: (import('../types').Settings | null)[] = [];
      const unsubscribe = backend.subscribeToSettings((s) => settings.push(s));

      expect(settings).toEqual([null]);
      expect(unsubscribe).not.toThrow();
    } finally {
      vi.stubGlobal('window', browserWindow);
    }
  });
});
