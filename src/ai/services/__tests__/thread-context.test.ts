import { describe, expect, it, vi, beforeEach } from 'vitest';
import { LocalStorageBackend } from '@/repositories/local-storage-backend';
import { saveConversationDraft } from '@/app/handlers/journal-handlers';
import { sendChatMessage, regenerateFromMessage } from '../chat-service';
import { generateChatCompletion } from '../openrouter-client';
import { prepareThreadSources, formatThreadMessage } from '@/ai/utils/thread-context';
import type { Entry } from '@/repositories/types';
import type { ChatMessage } from '@/ai/types/chat';

vi.mock('../openrouter-client', () => ({ generateChatCompletion: vi.fn().mockResolvedValue('Synthetic response') }));
const entry: Entry = { id: 'synthetic-source', title: 'Synthetic title', content: 'Synthetic passage. '.repeat(80), date: '2026-01-01', createdAt: '2026-01-01', updatedAt: '2026-01-02' };
const sources = prepareThreadSources([entry], [entry.id]);
const content = formatThreadMessage(sources, 'en');
const message: ChatMessage = { role: 'user', content, threadSources: sources, timestamp: new Date() };
const options = { apiKey: 'synthetic-key', language: 'en' as const, model: 'synthetic-model', readSources: vi.fn().mockResolvedValue([entry]) };

describe('explicit thread context', () => {
  beforeEach(() => vi.clearAllMocks());
  it('caps unique selections and passages', () => {
    expect(sources[0].passage).toHaveLength(600);
    expect(() => formatThreadMessage([{ ...sources[0], id: 'synthetic'.repeat(1000) }], 'en')).toThrow('too long');
    for (const ids of [[], ['a', 'b', 'c', 'd'], [entry.id, entry.id]]) {
      expect(() => prepareThreadSources([entry], ids)).toThrow();
    }
  });
  it('sends exactly the preview, retains provenance and honors the model without daily context', async () => {
    await sendChatMessage({ ...options, conversationHistory: [], userMessage: content, threadSources: sources, recentEntries: [{ content: 'Unselected synthetic entry', date: '2026-01-03' }] });
    const [payload, , settings] = vi.mocked(generateChatCompletion).mock.calls[0];
    expect(payload.at(-1)?.content).toBe(content);
    expect(content).toContain(`/?entry=${entry.id}`);
    expect(JSON.stringify(payload)).not.toContain('Unselected synthetic entry');
    expect(settings?.model).toBe('synthetic-model');
  });
  it.each([{ entries: [] }, { entries: [{ ...entry, content: 'Changed synthetic content' }] }, { entries: [{ ...entry, updatedAt: '2026-01-04' }] }])('blocks deleted or edited sources before provider invocation', async ({ entries }) => {
    await expect(sendChatMessage({ ...options, readSources: async () => entries, conversationHistory: [message], userMessage: 'Synthetic follow-up' })).rejects.toThrow('source');
    expect(generateChatCompletion).not.toHaveBeenCalled();
  });
  it('fails closed on lost permission', async () => {
    await expect(sendChatMessage({ ...options, readSources: async () => { throw new Error('Synthetic permission error'); }, conversationHistory: [message], userMessage: 'Synthetic follow-up' })).rejects.toThrow('unavailable');
    expect(generateChatCompletion).not.toHaveBeenCalled();
  });
  it('rechecks provenance after reload and regeneration', async () => {
    const reloaded = JSON.parse(JSON.stringify(message)) as ChatMessage;
    await regenerateFromMessage({ ...options, conversationHistory: [reloaded], messageIndex: 0 });
    expect(options.readSources).toHaveBeenCalledWith([entry.id]);
    expect(generateChatCompletion).toHaveBeenCalledTimes(1);
    await expect(regenerateFromMessage({ ...options, readSources: async () => [], conversationHistory: [reloaded], messageIndex: 0 })).rejects.toThrow();
    expect(generateChatCompletion).toHaveBeenCalledTimes(1);
  });
});

describe('thread draft persistence', () => {
  it('keeps source metadata through draft storage and a backend reload without sending', async () => {
    localStorage.clear();
    vi.clearAllMocks();
    const backend = new LocalStorageBackend();
    await backend.createEntry(entry.id, entry);
    const draftId = await saveConversationDraft({ backend, draftId: null, entryDateKey: '2026-01-03', conversationHistory: [{ ...message, timestamp: new Date() }] });
    const reloadedBackend = new LocalStorageBackend();
    const [draft] = await reloadedBackend.getEntries([draftId]);
    expect(draft.conversationHistory?.[0].threadSources).toEqual(sources);
    expect(draft.conversationHistory?.[0].content).toBe(content);
    expect(generateChatCompletion).not.toHaveBeenCalled();
    await sendChatMessage({ ...options, readSources: (ids) => reloadedBackend.getEntries(ids), conversationHistory: draft.conversationHistory!.map((stored) => ({ ...stored, timestamp: new Date(stored.timestamp) })), userMessage: 'Synthetic follow-up' });
    await reloadedBackend.deleteEntry(entry.id);
    await expect(sendChatMessage({ ...options, readSources: (ids) => reloadedBackend.getEntries(ids), conversationHistory: [message], userMessage: 'Synthetic follow-up' })).rejects.toThrow('unavailable');
  });
});
