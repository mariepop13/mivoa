import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ResumeThread } from '../resume-thread';
import { OpenRouterApiKeyContext } from '@/context/OpenRouterApiKeyContext';
import { LanguageContext } from '@/context/LanguageContext';

const mocks = vi.hoisted(() => ({ sendMessage: vi.fn(), entries: [1, 2, 3, 4].map((index) => ({ id: `synthetic-${index}`, title: `Synthetic ${index}`, content: `Synthetic passage ${index}`, date: '2026-01-01', updatedAt: '2026-01-02', linkedEntryIds: index === 1 ? ['synthetic-2'] : [] })) }));
vi.mock('@/repositories/storage-provider', () => ({ useAllEntries: () => ({ data: mocks.entries }), useStorage: () => ({ backend: {}, user: { uid: 'synthetic-user' } }) }));
vi.mock('@/hooks/use-thread-entries', () => ({ useThreadEntries: () => mocks.entries }));
vi.mock('@/context/ModelContext', () => ({ useModel: () => ({ selectedModel: 'synthetic-model' }) }));
vi.mock('@/hooks/use-chat-conversation', () => ({ useChatConversation: () => ({ sendMessage: mocks.sendMessage, messages: [], isTyping: false }) }));
vi.mock('@/components/chat-messages-list', () => ({ ChatMessagesList: () => null }));
vi.mock('@/components/chat-input-form', () => ({ ChatInputForm: () => null }));

function openThread() {
  render(<OpenRouterApiKeyContext.Provider value={{ apiKey: 'synthetic-key', setApiKey: vi.fn(), resetApiKey: vi.fn(), isLoading: false }}><LanguageContext.Provider value={{ language: 'en', setLanguage: vi.fn(), supportedLanguages: ['en', 'fr'], t: (key: string) => key, isLoading: false, error: null }}><ResumeThread /></LanguageContext.Provider></OpenRouterApiKeyContext.Provider>);
  fireEvent.click(screen.getByRole('button', { name: 'Resume a thread' }));
}

describe('thread selection and explicit send', () => {
  beforeEach(() => vi.clearAllMocks());
  it('caps selection at three, supports unselect, and cancels without sending', () => {
    openThread();
    const checkboxes = screen.getAllByRole('checkbox');
    checkboxes.slice(0, 3).forEach((checkbox) => fireEvent.click(checkbox));
    expect(checkboxes[3]).toBeDisabled();
    fireEvent.click(checkboxes[0]);
    expect(checkboxes[3]).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close / Cancel' }));
    expect(mocks.sendMessage).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Resume a thread' }));
    expect(screen.getAllByRole('checkbox').every((checkbox) => !(checkbox as HTMLInputElement).checked)).toBe(true);
  });
  it('sends exactly the displayed preview only on explicit confirmation', () => {
    openThread();
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    expect(mocks.sendMessage).not.toHaveBeenCalled();
    const preview = document.querySelector('pre')!.textContent;
    fireEvent.click(screen.getByRole('button', { name: 'Send and resume this thread' }));
    expect(mocks.sendMessage).toHaveBeenCalledWith(preview, [expect.objectContaining({ id: 'synthetic-1', passage: 'Synthetic passage 1' })]);
  });
  it('removes the old preview after unselecting a source', () => {
    openThread();
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    expect(screen.queryByRole('button', { name: 'Send and resume this thread' })).toBeNull();
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });
});
