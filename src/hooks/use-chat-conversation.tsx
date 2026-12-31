import { recall } from '@/lib/local-memory';
import { useStorage } from '@/repositories/storage-provider';
import { useState, useEffect, useCallback, useContext, useRef, useMemo } from 'react';
import { OpenRouterApiKeyContext } from '@/context/OpenRouterApiKeyContext';
import { LanguageContext } from '@/context/LanguageContext';
import { useModel } from '@/context/ModelContext';
import { sendChatMessage, generateInitialMessage } from '@/ai/services/chat-service';
import { useMessageEditing } from '@/hooks/use-message-editing';
import type { ChatMessage, ThreadSource } from '@/ai/types/chat';
import type { RecentEntry } from '@/ai/types/journal';

interface UseChatConversationParams {
  dateKey?: string;
  onDraftSave?: (messages: ChatMessage[], draftId: string | null) => Promise<string | null>;
  onDraftDelete?: (draftId: string) => Promise<void>;
  recentEntries?: RecentEntry[];
}

interface UseChatConversationResult {
  messages: ChatMessage[];
  isTyping: boolean;
  error: string | null;
  sendMessage: (content: string, threadSources?: ThreadSource[]) => Promise<void>;
  resetConversation: () => Promise<void>;
  loadConversation: (messages: ChatMessage[], draftId?: string | null) => void;
  editMessage: (messageIndex: number, newContent: string) => Promise<void>;
  regenerateFrom: (messageIndex: number) => Promise<void>;
  deleteMessage: (messageIndex: number) => Promise<void>;
  undoEdit: (messageIndex: number) => Promise<void>;
  isEditing: boolean;
  isRegenerating: boolean;
  draftId: string | null;
}

const DRAFT_SAVE_DEBOUNCE_MS = 500;

// eslint-disable-next-line max-lines-per-function
export function useChatConversation(params?: UseChatConversationParams): UseChatConversationResult {
  const { dateKey, onDraftSave, onDraftDelete, recentEntries } = params || {};
  const { backend, user } = useStorage();
  const readSources = useCallback(async (ids: string[]) => {
    if (!backend || !user) throw new Error('Sources unavailable');
    return backend.getEntries(ids, { requireFresh: true });
  }, [backend, user]);
  const { apiKey } = useContext(OpenRouterApiKeyContext);
  const { language, isLoading: loadingLanguage } = useContext(LanguageContext);
  const { selectedModel } = useModel();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  // Tracks the draft ID or entry ID for which initialization has occurred.
  // Changed from boolean to string | null to properly handle draft/entry switching
  // and prevent re-initialization when switching between drafts and entries.
  const hasInitializedRef = useRef<string | null>(null);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const lang = (language || 'en') as 'en' | 'fr';

  const conversationHistory = useMemo(() => messages, [messages]);

  const scheduleDraftSave = useCallback((finalMessages: ChatMessage[]) => {
    if (!onDraftSave || !dateKey || finalMessages.length === 0) {
      return;
    }

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(async () => {
      try {
        const savedDraftId = await onDraftSave(finalMessages, draftId);
        if (savedDraftId) {
          setDraftId(savedDraftId);
        }
      } catch (err) {
        console.error('Failed to save draft:', err);
      }
    }, DRAFT_SAVE_DEBOUNCE_MS);
  }, [onDraftSave, dateKey, draftId]);

  const handleDraftSave = useCallback(async (updatedMessages: ChatMessage[]) => {
    if (!onDraftSave || !dateKey || updatedMessages.length === 0) {
      return;
    }
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    try {
      const savedDraftId = await onDraftSave(updatedMessages, draftId);
      if (savedDraftId) {
        setDraftId(savedDraftId);
      } else if (updatedMessages.some((message) => message.threadSources?.length || message.memoryRefs?.length)) {
        setError(lang === 'fr' ? 'Échec de la sauvegarde du fil.' : 'Thread could not be saved.');
      }
    } catch (err) {
      setError(lang === 'fr' ? 'Échec de la sauvegarde du fil.' : 'Thread could not be saved.');
      console.error('Failed to save draft:', err);
    }
  }, [onDraftSave, dateKey, draftId, lang]);

  const handleMessagesUpdate = useCallback((updatedMessages: ChatMessage[]) => {
    setMessages(updatedMessages);
  }, []);

  const {
    editMessage: editMessageInternal,
    regenerateFrom: regenerateFromInternal,
    deleteMessage: deleteMessageInternal,
    undoEdit: undoEditInternal,
    isEditing,
    isRegenerating,
    error: editingError,
  } = useMessageEditing({
    messages,
    onMessagesUpdate: handleMessagesUpdate,
    onDraftSave: handleDraftSave,
    recentEntries,
    draftId,
  });

  useEffect(() => {
    const currentDraftKey = draftId || '';
    const isInitialized = hasInitializedRef.current !== null;
    if (!loadingLanguage && !draftId && !isInitialized && messages.length === 0) {
      const initialMessageContent = generateInitialMessage(lang);
      const initialMessage: ChatMessage = {
        role: 'assistant',
        content: initialMessageContent,
        timestamp: new Date(),
      };
      setMessages([initialMessage]);
      hasInitializedRef.current = currentDraftKey;
    }
  }, [draftId, messages.length, lang, selectedModel, loadingLanguage]);

  const loadConversation = useCallback((loadedMessages: ChatMessage[], loadedDraftId?: string | null): void => {
    if (loadedDraftId !== undefined) {
      const draftKey = loadedDraftId || '';
      hasInitializedRef.current = draftKey;
      setDraftId(loadedDraftId);
    } else {
      hasInitializedRef.current = loadedMessages.length > 0 ? '' : null;
      setDraftId(null);
    }
    setMessages(loadedMessages);
    setError(null);
    setIsTyping(false);
  }, []);

  const sendMessage = useCallback(async (content: string, threadSources?: ThreadSource[]) => {
    if (!apiKey) {
      setError('API key not configured');
      return;
    }

    if (!content.trim()) {
      return;
    }

    const userMessage: ChatMessage = {
      ...(threadSources ? { threadSources } : {}),
      role: 'user',
      content: content.trim(),
      timestamp: new Date(),
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setIsTyping(true);
    setError(null);

    try {
      const memory = threadSources || !user ? undefined : await recall(backend, userMessage.content, messages, draftId, lang);
      const response = await sendChatMessage({
        ...(memory ? { memoryContext: memory.context } : {}),
        conversationHistory,
        userMessage: userMessage.content,
        apiKey,
        language: lang,
        model: selectedModel,
        recentEntries: memory?.suppressRecentEntries ? undefined : recentEntries,
        ...(threadSources || messages.some((message) => message.threadSources?.length) ? { readSources } : {}),
        ...(threadSources ? { threadSources } : {}),
      });

      const assistantMessage: ChatMessage = {
        role: 'assistant',
        content: response,
        ...(memory && memory.refs.length ? { memoryRefs: memory.refs } : {}),
        timestamp: new Date(),
      };

      const finalMessages = [...updatedMessages, assistantMessage];
      setMessages(finalMessages);
      if (finalMessages.some((message) => message.threadSources?.length || message.memoryRefs?.length)) {
        await handleDraftSave(finalMessages);
      } else {
        scheduleDraftSave(finalMessages);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to send message';
      setError(message);

    } finally {
      setIsTyping(false);
    }
  }, [backend, user, draftId, handleDraftSave, readSources, apiKey, messages, lang, selectedModel, recentEntries, scheduleDraftSave, conversationHistory]);

  const resetConversation = useCallback(async (): Promise<void> => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }
    
    const currentDraftId = draftId;
    setMessages([]);
    setError(null);
    setIsTyping(false);
    setDraftId(null);
    hasInitializedRef.current = '';

    if (currentDraftId && onDraftDelete) {
      try {
        await onDraftDelete(currentDraftId);
      } catch (err) {
        console.error('Failed to delete draft:', err);
      }
    }
  }, [draftId, onDraftDelete]);

  useEffect(() => () => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
  }, []);

  return {
    messages,
    isTyping: isTyping || isRegenerating,
    error: error || editingError,
    sendMessage,
    resetConversation,
    loadConversation,
    editMessage: editMessageInternal,
    regenerateFrom: regenerateFromInternal,
    deleteMessage: deleteMessageInternal,
    undoEdit: undoEditInternal,
    isEditing,
    isRegenerating,
    draftId,
  };
}

