'use client';

import { memo, useState, useCallback } from 'react';
import { useChatConversation } from '@/hooks/use-chat-conversation';
import { useConversationLoader } from '@/hooks/use-conversation-loader';
import { ChatMessagesList } from '@/components/chat-messages-list';
import { ChatInputForm } from '@/components/chat-input-form';
import { DraftDeleteButton } from '@/components/draft-delete-button';
import { DraftDeleteDialog } from '@/components/draft-delete-dialog';
import { useTranslation } from '@/hooks/use-translation';
import type { ChatMessage } from '@/ai/types/chat';
import type { JournalEntryData } from '@/hooks/use-journal-entries';
import type { RecentEntry } from '@/ai/types/journal';
import { ResumeThread } from '@/components/resume-thread';
import { getEntryKind } from '@/utils/entry-kind';

const MIN_MESSAGES_FOR_SUMMARY = 2;

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
  memoryRefs?: import('@/ai/types/chat').MemoryRef[];
  threadSources?: import('@/ai/types/chat').ThreadSource[];
  timestamp: Date;
}

interface JournalChatProps {
  onSummarize?: (conversationHistory: ConversationMessage[], draftId?: string | null) => void;
  isLoadingSummary?: boolean;
  dateKey?: string;
  onDraftSave?: (messages: ChatMessage[], draftId: string | null) => Promise<string | null>;
  onDraftDelete?: (draftId: string) => Promise<void>;
  initialDraft?: { messages: ChatMessage[]; draftId: string | null; entryId: string | null } | null;
  onViewModeChange?: (mode: 'chat' | 'summary') => void;
  draftData?: (JournalEntryData & { id: string }) | null;
  recentEntries?: RecentEntry[];
}

function convertTimestamp(timestamp: Date | { toDate(): Date }): Date {
  return timestamp instanceof Date ? timestamp : timestamp.toDate();
}

function useDraftDeletionHandler(
  currentDraftId: string | null,
  onDraftDelete?: (draftId: string) => Promise<void>,
  loadConversation?: (messages: ChatMessage[], draftId: string | null) => void
) {
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteDraft = useCallback(async () => {
    if (!currentDraftId || !onDraftDelete) return;
    
    setIsDeleting(true);
    try {
      await onDraftDelete(currentDraftId);
      setDeleteDialogOpen(false);
      loadConversation?.([], null);
    } catch (error) {
      console.error('Failed to delete draft:', error);
    } finally {
      setIsDeleting(false);
    }
  }, [currentDraftId, onDraftDelete, loadConversation]);

  return {
    deleteDialogOpen,
    setDeleteDialogOpen,
    isDeleting,
    handleDeleteDraft,
  };
}

function JournalChatComponent({
  onSummarize,
  isLoadingSummary = false,
  dateKey,
  onDraftSave,
  onDraftDelete,
  initialDraft,
  onViewModeChange,
  draftData,
  recentEntries,
}: JournalChatProps): React.JSX.Element {
  const { t } = useTranslation();
  const {
    messages,
    isTyping,
    error,
    sendMessage,
    loadConversation,
    editMessage,
    regenerateFrom,
    deleteMessage,
    undoEdit,
    isRegenerating,
    draftId,
  } = useChatConversation({
    dateKey,
    onDraftSave,
    onDraftDelete,
    recentEntries,
  });
  const currentDraftId = initialDraft?.draftId || initialDraft?.entryId || null;
  const isDraftActive = Boolean(currentDraftId && draftData && getEntryKind(draftData) === 'draft');

  const { deleteDialogOpen, setDeleteDialogOpen, isDeleting, handleDeleteDraft } = useDraftDeletionHandler(
    currentDraftId,
    onDraftDelete,
    loadConversation
  );

  useConversationLoader({
    initialDraft,
    loadConversation,
  });

  const handleSummarize = () => {
    if (!onSummarize) return;
    const conversationHistory = messages.map((msg) => ({
      role: msg.role,
      ...(msg.memoryRefs ? { memoryRefs: msg.memoryRefs } : {}),
      ...(msg.threadSources ? { threadSources: msg.threadSources } : {}),
      content: msg.content,
      timestamp: convertTimestamp(msg.timestamp),
    }));
    const entryId = initialDraft?.entryId || null;
    const finalDraftId = draftId || entryId;
    onSummarize(conversationHistory, finalDraftId);
    if (onViewModeChange) {
      onViewModeChange('summary');
    }
  };

  const hasUserMessages = messages.some((msg) => msg.role === 'user');
  const canSummarize = !isTyping && !error && messages.length >= MIN_MESSAGES_FOR_SUMMARY && hasUserMessages;

  return (
    <div className="flex flex-col h-full min-h-0 flex-1">
      <ResumeThread
        key={currentDraftId || dateKey}
        manual={messages.some(message => message.threadSources?.length)}
        onContinue={sendMessage}
        busy={isTyping || isLoadingSummary || (hasUserMessages && !draftId && !error)}
        entryId={initialDraft?.entryId}
      />
      {isDraftActive && onDraftDelete && (
        <div className="border-b border-border/60 bg-card/50 backdrop-blur-sm px-4 sm:px-6 py-3 flex items-center justify-end">
          <DraftDeleteButton
            onClick={() => setDeleteDialogOpen(true)}
            isLoading={isDeleting}
            disabled={isDeleting || isTyping}
            variant="ghost"
            size="sm"
            aria-label={t('deleteDraft')}
          />
        </div>
      )}
      <ChatMessagesList
        messages={messages}
        isTyping={isTyping}
        isRegenerating={isRegenerating}
        error={error}
        onEdit={editMessage}
        onDelete={deleteMessage}
        onRegenerate={regenerateFrom}
        onUndoEdit={undoEdit}
      />
      <ChatInputForm
        onSend={sendMessage}
        isTyping={isTyping}
        canSummarize={canSummarize}
        onSummarize={handleSummarize}
        isLoadingSummary={isLoadingSummary}
      />
      {draftData && (
        <DraftDeleteDialog
          open={deleteDialogOpen}
          onOpenChange={setDeleteDialogOpen}
          onConfirm={handleDeleteDraft}
          draft={draftData}
          isLoading={isDeleting}
        />
      )}
    </div>
  );
}

export const JournalChat = memo(JournalChatComponent);
