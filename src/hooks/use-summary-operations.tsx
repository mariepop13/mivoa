import { validateThreadSources } from '@/ai/utils/thread-context';
import { useCallback, useContext } from 'react';
import { useStorage } from '@/repositories/storage-provider';
import { generateEntryId, saveSummaryAsEntry, triggerEntryAnalysis } from '@/app/handlers/journal-handlers';
import { generateConversationSummary } from '@/ai/services/conversation-summary-service';
import { OpenRouterApiKeyContext } from '@/context/OpenRouterApiKeyContext';
import { LanguageContext } from '@/context/LanguageContext';
import { useModel } from '@/context/ModelContext';
import { useEntryAnalysis } from './use-entry-analysis';
import type { ChatMessage } from '@/ai/types/chat';
import type { StorageBackend } from '@/repositories/storage-backend';

interface UseSummaryOperationsParams {
  dateKey: string;
  updateEntryState: (entryId: string, newContent: string, newTitle: string) => void;
  setIsGeneratingSummary: (value: boolean) => void;
  setSaveError: (error: string | null) => void;
}

interface UseSummaryOperationsResult {
  handleSummarizeConversation: (
    conversationHistory: Array<{ role: 'user' | 'assistant'; content: string; timestamp: Date; memoryRefs?: import('@/ai/types/chat').MemoryRef[]; threadSources?: import('@/ai/types/chat').ThreadSource[] }>,
    draftId?: string | null
  ) => Promise<void>;
}

function convertToChatMessages(
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string; timestamp: Date; memoryRefs?: import('@/ai/types/chat').MemoryRef[]; threadSources?: import('@/ai/types/chat').ThreadSource[] }>
): ChatMessage[] {
  return conversationHistory.map((msg) => ({
    role: msg.role,
    ...(msg.memoryRefs ? { memoryRefs: msg.memoryRefs } : {}),
    ...(msg.threadSources ? { threadSources: msg.threadSources } : {}),
    content: msg.content,
    timestamp: msg.timestamp,
  }));
}

async function performSummarization({
  conversationHistory,
  draftId,
  dateKey,
  apiKey,
  backend,
  language,
  selectedModel,
  analyze,
  updateEntryState,
}: {
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string; timestamp: Date; memoryRefs?: import('@/ai/types/chat').MemoryRef[]; threadSources?: import('@/ai/types/chat').ThreadSource[] }>;
  draftId?: string | null;
  dateKey: string;
  apiKey: string;
  backend: StorageBackend;
  language: string | null;
  selectedModel: string | undefined;
  analyze: ReturnType<typeof useEntryAnalysis>['analyze'];
  updateEntryState: (entryId: string, newContent: string, newTitle: string) => void;
}): Promise<void> {
  const lang = (language || 'en') as 'en' | 'fr';
  const chatMessages = convertToChatMessages(conversationHistory);
  await validateThreadSources(chatMessages, lang, (ids) => backend.getEntries(ids, { requireFresh: true }));
  const summary = await generateConversationSummary(chatMessages, apiKey, lang, selectedModel);
  const entryId = draftId || generateEntryId(dateKey);
  await saveSummaryAsEntry({
    entryId,
    entryDateKey: dateKey,
    summary,
    conversationHistory,
    backend,
    draftId,
  });
  updateEntryState(entryId, summary.content, summary.title);
  triggerEntryAnalysis({ content: summary.content, entryId, backend, analyze });
}

export function useSummaryOperations({
  dateKey,
  updateEntryState,
  setIsGeneratingSummary,
  setSaveError,
}: UseSummaryOperationsParams): UseSummaryOperationsResult {
  const { backend } = useStorage();
  const { language } = useContext(LanguageContext);
  const { apiKey } = useContext(OpenRouterApiKeyContext);
  const { selectedModel } = useModel();
  const { analyze } = useEntryAnalysis();

  const handleSummarizeConversation = useCallback(async (
    conversationHistory: Array<{ role: 'user' | 'assistant'; content: string; timestamp: Date; memoryRefs?: import('@/ai/types/chat').MemoryRef[]; threadSources?: import('@/ai/types/chat').ThreadSource[] }>,
    draftId?: string | null
  ) => {
    if (!apiKey || !backend) {
      setSaveError('API key not configured or services unavailable');
      return;
    }
    setIsGeneratingSummary(true);
    setSaveError(null);
    try {
      await performSummarization({
        conversationHistory,
        draftId,
        dateKey,
        apiKey,
        backend,
        language,
        selectedModel,
        analyze,
        updateEntryState,
      });
    } catch (error) {
      console.error('Failed to generate summary:', error);
      setSaveError(error instanceof Error ? error.message : 'Error generating summary');
    } finally {
      setIsGeneratingSummary(false);
    }
  }, [
    apiKey,
    backend,
    language,
    dateKey,
    updateEntryState,
    analyze,
    selectedModel,
    setIsGeneratingSummary,
    setSaveError,
  ]);

  return { handleSummarizeConversation } satisfies UseSummaryOperationsResult;
}
