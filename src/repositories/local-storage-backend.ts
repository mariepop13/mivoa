import { readIndex, storeIndex } from '@/lib/memory-index';
import { invalidatePendingOAuth, syncOAuthLogout } from '@/lib/openrouter-oauth';
import type { StorageBackend } from './storage-backend';
import type { AppUser, Entry, EntryCreateData, EntryUpdateData, Settings, Unsubscribe } from './types';

const STORAGE_KEY_ENTRIES = 'mivoa:local:entries:v1';
const STORAGE_KEY_SETTINGS = 'mivoa:local:settings:v1';
const ENTRIES_CHANGED_EVENT = 'mivoa:entries:changed';
const SETTINGS_CHANGED_EVENT = 'mivoa:settings:changed';
const LOCAL_USER: AppUser = {
  uid: 'local',
  displayName: 'Local User',
  email: null,
  photoURL: null,
};

function getLocalStorage(): Storage | null {
  if (typeof window === 'undefined') return null;

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readEntries(): Record<string, Entry> {
  const storage = getLocalStorage();
  if (!storage) return {};

  try {
    const raw = storage.getItem(STORAGE_KEY_ENTRIES);
    return raw ? (JSON.parse(raw) as Record<string, Entry>) : {};
  } catch {
    return {};
  }
}

function writeEntries(entries: Record<string, Entry>): void {
  const storage = getLocalStorage();
  if (!storage) return;

  try {
    storage.setItem(STORAGE_KEY_ENTRIES, JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(ENTRIES_CHANGED_EVENT));
  } catch (error) {
    console.error(`Failed to write entries to localStorage (key: ${STORAGE_KEY_ENTRIES}):`, error);
    throw error;
  }
}

function readSettings(): Settings | null {
  const storage = getLocalStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(STORAGE_KEY_SETTINGS);
    return raw ? (JSON.parse(raw) as Settings) : null;
  } catch {
    return null;
  }
}

function writeSettings(settings: Settings): void {
  const storage = getLocalStorage();
  if (!storage) return;

  try {
    const previous = readSettings();
    storage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    if (previous?.openRouterApiKey !== settings.openRouterApiKey) {
      const state = readIndex();
      if (state.batch) storeIndex({ ...state, automatic: false, batch: '' });
    }
    window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_EVENT));
  } catch (error) {
    console.error(`Failed to write settings to localStorage (key: ${STORAGE_KEY_SETTINGS}):`, error);
    throw error;
  }
}

function subscribeToLocalEvent(eventName: string, callback: () => void): Unsubscribe {
  if (typeof window === 'undefined') return () => {};

  window.addEventListener(eventName, callback);
  return () => window.removeEventListener(eventName, callback);
}

export class LocalStorageBackend implements StorageBackend {
  memorySettings() { return readSettings(); }

  memoryEntries(): Entry[] {
    return Object.values(readEntries());
  }

  restoreMissing(entries: Entry[]): number {
    const storage = getLocalStorage();
    if (!storage) throw new Error('Storage unavailable');
    const current = JSON.parse(storage.getItem(STORAGE_KEY_ENTRIES) ?? '{}');
    if (!current || Array.isArray(current) || typeof current !== 'object') throw new Error('Invalid journal');
    const additions = entries.filter(entry => !Object.hasOwn(current, entry.id));
    if (additions.length) {
      writeEntries({ ...current, ...Object.fromEntries(additions.map(entry => [entry.id, entry])) });
    }
    return additions.length;
  }

  subscribeToAuthState(callback: (user: AppUser | null) => void): Unsubscribe {
    callback(LOCAL_USER);
    return () => {};
  }

  subscribeToEntriesByDate(dateKey: string, callback: (entries: Entry[]) => void): Unsubscribe {
    const notify = (): void => {
      const all = readEntries();
      callback(Object.values(all).filter((entry) => entry.date === dateKey));
    };
    notify();
    return subscribeToLocalEvent(ENTRIES_CHANGED_EVENT, notify);
  }

  subscribeToEntry(entryId: string, callback: (entry: Entry | null) => void): Unsubscribe {
    const notify = (): void => {
      const all = readEntries();
      callback(all[entryId] ?? null);
    };
    notify();
    return subscribeToLocalEvent(ENTRIES_CHANGED_EVENT, notify);
  }

  subscribeToAllEntries(callback: (entries: Entry[]) => void): Unsubscribe {
    const notify = (): void => callback(Object.values(readEntries()));
    notify();
    return subscribeToLocalEvent(ENTRIES_CHANGED_EVENT, notify);
  }

  subscribeToEntriesInDateRange(fromKey: string, toKey: string, callback: (entries: Entry[]) => void): Unsubscribe {
    const notify = (): void => {
      const all = readEntries();
      callback(Object.values(all).filter((entry) => entry.date >= fromKey && entry.date <= toKey));
    };
    notify();
    return subscribeToLocalEvent(ENTRIES_CHANGED_EVENT, notify);
  }

  subscribeToSettings(callback: (settings: Settings | null) => void): Unsubscribe {
    const notify = (): void => callback(readSettings());
    notify();
    if (typeof window === 'undefined') return () => {};
    const unsubscribe = subscribeToLocalEvent(SETTINGS_CHANGED_EVENT, notify);
    const syncSettings = (event: StorageEvent) => {
      syncOAuthLogout(event.key);
      if (event.key !== STORAGE_KEY_SETTINGS && event.key !== null) return;
      notify();
    };
    window.addEventListener('storage', syncSettings);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', syncSettings);
    };
  }

  async getEntries(ids: string[]): Promise<Entry[]> {
    const all = readEntries();
    return ids.map((id) => all[id]).filter((entry): entry is Entry => entry !== undefined);
  }

  async createEntry(entryId: string, data: EntryCreateData): Promise<void> {
    const now = new Date().toISOString();
    const entries = readEntries();
    entries[entryId] = { ...data, id: entryId, createdAt: data.createdAt ?? now, updatedAt: data.updatedAt ?? now };
    writeEntries(entries);
  }

  async updateEntry(entryId: string, data: EntryUpdateData): Promise<void> {
    const entries = readEntries();
    if (!entries[entryId]) throw new Error(`Entry ${entryId} not found`);
    entries[entryId] = { ...entries[entryId], ...data, updatedAt: new Date().toISOString() };
    writeEntries(entries);
  }

  async deleteEntry(entryId: string): Promise<void> {
    const entries = readEntries();
    delete entries[entryId];
    writeEntries(entries);
  }

  async linkEntries(fromId: string, toId: string): Promise<void> {
    const entries = readEntries();
    const addLink = (entry: Entry, otherId: string): Entry => ({
      ...entry,
      linkedEntryIds: [...new Set([...(entry.linkedEntryIds ?? []), otherId])],
      updatedAt: new Date().toISOString(),
    });
    if (entries[fromId]) entries[fromId] = addLink(entries[fromId], toId);
    if (entries[toId]) entries[toId] = addLink(entries[toId], fromId);
    writeEntries(entries);
  }

  async unlinkEntries(fromId: string, toId: string): Promise<void> {
    const entries = readEntries();
    const removeLink = (entry: Entry, otherId: string): Entry => ({
      ...entry,
      linkedEntryIds: (entry.linkedEntryIds ?? []).filter((id) => id !== otherId),
      updatedAt: new Date().toISOString(),
    });
    if (entries[fromId]) entries[fromId] = removeLink(entries[fromId], toId);
    if (entries[toId]) entries[toId] = removeLink(entries[toId], fromId);
    writeEntries(entries);
  }

  async updateSettings(data: Partial<Settings>): Promise<void> {
    if (Object.hasOwn(data, 'openRouterApiKey') && !data.openRouterApiKey && getLocalStorage()) {
      invalidatePendingOAuth();
    }
    writeSettings({ ...readSettings(), ...data });
  }

  async signOut(): Promise<void> {
    const storage = getLocalStorage();
    if (!storage) throw new Error('Storage unavailable');
    invalidatePendingOAuth();
    const settings = readSettings();
    if (settings) {
      writeSettings({ ...settings, openRouterApiKey: undefined });
    } else {
      storage.removeItem(STORAGE_KEY_SETTINGS);
      window.dispatchEvent(new CustomEvent(SETTINGS_CHANGED_EVENT));
    }
  }
}
