'use client';

import { JournalGrowth, type GrowthView } from './journal-growth';
import { QuestionContext } from './question-context';
import { useMemo, useState } from 'react';
import { EntriesPage, type EntriesPageProps } from './entries-page';
import { JournalHeader } from './journal-header';
import { JournalEntry } from '@/components/journal-entry';
import { JournalChat } from '@/components/journal-chat';
import { JournalBottomBar } from '@/components/journal-bottom-bar';
import { JournalViewTabs } from '@/components/journal-view-tabs';
import type { JournalEntryData, RecentJournalEntry } from '@/hooks/use-journal-entries';
import { useViewMode } from '@/hooks/use-view-mode';
import type { ChatMessage } from '@/ai/types/chat';
import { cn } from '@/lib/utils';
import { convertTimestampToDate } from '@/utils/journal-utils';
import { getEntryKind } from '@/utils/entry-kind';

function mapConversationHistory(
  conversationHistory: Array<{
    role: 'user' | 'assistant';
    content: string;
    memoryRefs?: import('@/ai/types/chat').MemoryRef[];
    threadSources?: import('@/ai/types/chat').ThreadSource[];
    timestamp: { toDate(): Date } | Date | string;
  }> | undefined
): ChatMessage[] {
  if (!conversationHistory) {
    return [];
  }
  return conversationHistory.map((msg) => ({
    role: msg.role,
    ...(msg.memoryRefs ? { memoryRefs: msg.memoryRefs } : {}),
    ...(msg.threadSources ? { threadSources: msg.threadSources } : {}),
    content: msg.content,
    timestamp: convertTimestampToDate(msg.timestamp),
  }));
}

export interface EntryState {
  selectedDate: Date;
  selectedEntryId: string | null;
  selectedEntry: (JournalEntryData & { id: string }) | undefined;
  selectedEntryData: JournalEntryData | null;
  content: string;
  title: string;
  recentEntries: RecentJournalEntry[];
  linksVersion: number;
}

export interface EntryActions {
  onContentChange: (content: string) => void;
  onSave: () => void;
  onDelete: () => Promise<void>;
  onChangeDate?: (date: Date) => Promise<void>;
  onNavigateToEntry?: (entry: JournalEntryData & { id: string }) => void;
  onLinksUpdated?: () => void;
}

export interface SaveState {
  isSaving: boolean;
  lastSavedAt: Date | null;
  saveError: string | null;
}

export interface ConversationState {
  isGeneratingSummary: boolean;
  onSummarize: (conversationHistory: Array<{ role: 'user' | 'assistant'; content: string; timestamp: Date; memoryRefs?: import('@/ai/types/chat').MemoryRef[]; threadSources?: import('@/ai/types/chat').ThreadSource[] }>, draftId?: string | null) => Promise<void>;
  handleSaveDraft: (messages: Array<{ role: 'user' | 'assistant'; content: string; timestamp: Date; memoryRefs?: import('@/ai/types/chat').MemoryRef[]; threadSources?: import('@/ai/types/chat').ThreadSource[] }>, draftId: string | null, entryId?: string | null) => Promise<string | null>;
  handleDeleteDraft: (draftId: string) => Promise<void>;
  conversationEntryForDate: (JournalEntryData & { id: string }) | null;
}

interface JournalMainContentProps {
  threadRequest?: { id: string; mode?: 'chat' | 'summary' } | null;
  entry: EntryState;
  actions: EntryActions;
  save: SaveState;
  conversation: ConversationState;
  dateKey: string;
  onNew: EntriesPageProps['onNew'];
  onTemplate: EntriesPageProps['onTemplate'];
  onOpenThread: (id: string) => void;
}

interface InitialConversation {
  messages: ChatMessage[];
  draftId: string | null;
  entryId: string | null;
}

function getInitialConversation(
  isDraftSelected: boolean,
  isConversationEntrySelected: boolean,
  selectedEntry: (JournalEntryData & { id: string }) | undefined
): InitialConversation | null {
  if (!selectedEntry) {
    return null;
  }

  const messages = mapConversationHistory(selectedEntry.conversationHistory);

  if (isDraftSelected) {
    return { messages, draftId: selectedEntry.id, entryId: null };
  }

  if (isConversationEntrySelected) {
    return { messages, draftId: null, entryId: selectedEntry.id };
  }

  return null;
}

function createDraftSaveWrapper(
  handleSaveDraft: ConversationState['handleSaveDraft'],
  initialConversation: InitialConversation | null
) {
  return async (messages: ChatMessage[], draftId: string | null): Promise<string | null> => {
    const conversationHistory = messages.map((msg) => ({
      role: msg.role,
      ...(msg.memoryRefs ? { memoryRefs: msg.memoryRefs } : {}),
      ...(msg.threadSources ? { threadSources: msg.threadSources } : {}),
      content: msg.content,
      timestamp: convertTimestampToDate(msg.timestamp),
    }));
    const entryId = initialConversation?.entryId || null;
    return handleSaveDraft(conversationHistory, draftId, entryId);
  };
}

function getCardClassName(shouldShowTabs: boolean, chat: boolean): string {
  const baseClasses =
    "bg-card rounded-lg sm:rounded-xl border border-border shadow-sm flex flex-col transition-all duration-300 ease-in-out";
  const minHeightClasses = shouldShowTabs
    ? "min-h-[calc(100vh-12rem)] sm:min-h-[600px] lg:min-h-[650px]"
    : "min-h-[calc(100vh-10rem)] sm:min-h-[500px] lg:min-h-[550px]";
  return cn(baseClasses, chat ? 'min-h-0 flex-1' : minHeightClasses);
}

interface ChatContentProps {
  onSummarize: ConversationState['onSummarize'];
  isGeneratingSummary: boolean;
  dateKey: string;
  onDraftSaveWrapper: (messages: ChatMessage[], draftId: string | null) => Promise<string | null>;
  handleDeleteDraft: ConversationState['handleDeleteDraft'];
  initialConversation: InitialConversation | null;
  setViewMode: (mode: 'chat' | 'summary') => void;
  selectedEntry: (JournalEntryData & { id: string }) | undefined;
  recentEntries: EntryState['recentEntries'];
}

function ChatContent({
  onSummarize,
  isGeneratingSummary,
  dateKey,
  onDraftSaveWrapper,
  handleDeleteDraft,
  initialConversation,
  setViewMode,
  selectedEntry,
  recentEntries,
}: ChatContentProps): React.JSX.Element {
  return (
    <JournalChat
      onSummarize={onSummarize}
      isLoadingSummary={isGeneratingSummary}
      dateKey={dateKey}
      onDraftSave={onDraftSaveWrapper}
      onDraftDelete={handleDeleteDraft}
      initialDraft={initialConversation}
      onViewModeChange={setViewMode}
      draftData={selectedEntry?.isDraft ? selectedEntry : null}
      recentEntries={recentEntries}
    />
  );
}

interface EntryContentProps {
  selectedDate: Date;
  content: string;
  title: string;
  onContentChange: (content: string) => void;
  onSave: () => void;
  onDelete: () => Promise<void>;
  onChangeDate?: (date: Date) => Promise<void>;
  isSaving: boolean;
  lastSavedAt: Date | null;
  saveError: string | null;
  selectedEntryId: string | null;
  selectedEntry: (JournalEntryData & { id: string }) | undefined;
  selectedEntryData: JournalEntryData | null;
  recentEntries: RecentJournalEntry[];
  onNavigateToEntry?: (entry: JournalEntryData & { id: string }) => void;
  onLinksUpdated?: () => void;
}

function EntryContent({
  selectedDate,
  content,
  title,
  onContentChange,
  onSave,
  onDelete,
  onChangeDate,
  isSaving,
  lastSavedAt,
  saveError,
  selectedEntryId,
  selectedEntry,
  selectedEntryData,
  recentEntries,
  onNavigateToEntry,
  onLinksUpdated,
}: EntryContentProps): React.JSX.Element {
  return (
    <JournalEntry
      date={selectedDate}
      content={content}
      title={title}
      onContentChange={onContentChange}
      onSave={onSave}
      onDelete={onDelete}
      onChangeDate={onChangeDate}
      isLoading={isSaving}
      isSaved={lastSavedAt !== null && !isSaving}
      error={saveError}
      hideDate={false}
      canDelete={Boolean(selectedEntryId)}
      recentEntries={recentEntries}
      places={selectedEntry?.places}
      characters={selectedEntry?.characters}
      themes={selectedEntry?.themes}
      themeEmojis={selectedEntry?.themeEmojis}
      moods={selectedEntry?.moods}
      moodEmojis={selectedEntry?.moodEmojis}
      entryId={selectedEntryId}
      linkedEntryIds={selectedEntryData?.linkedEntryIds || selectedEntry?.linkedEntryIds}
      onNavigateToEntry={onNavigateToEntry}
      onLinksUpdated={onLinksUpdated}
    />
  );
}

export function JournalMainContent({
  entry,
  actions,
  save,
  conversation,
  dateKey,
  onNew, onTemplate, onOpenThread,
  threadRequest,
}: JournalMainContentProps): React.JSX.Element {
  const {
    selectedDate,
    selectedEntryId,
    selectedEntry,
    selectedEntryData,
    content,
    title,
    recentEntries,
  } = entry;

  const {
    onContentChange,
    onSave,
    onDelete,
    onChangeDate,
    onNavigateToEntry,
    onLinksUpdated,
  } = actions;

  const { isSaving, lastSavedAt, saveError } = save;

  const {
    isGeneratingSummary,
    onSummarize,
    handleSaveDraft,
    handleDeleteDraft,
  } = conversation;

  const {
    viewMode,
    setViewMode,
    isDraftSelected,
    isConversationEntrySelected,
    shouldShowTabs,
    shouldShowChat,
  } = useViewMode({
    threadRequest,
    selectedEntryId,
    selectedEntry,
  });

  const [entriesOpen, setEntriesOpen] = useState(false);
  function canLeave() {
    return content === (selectedEntryData?.content ?? '') || window.confirm(document.documentElement.lang === 'fr'
      ? 'Continuer et perdre les modifications non enregistrées ?'
      : 'Continue and discard unsaved changes?');
  }
  function openNote(note: Parameters<EntriesPageProps['onOpen']>[0], thread = false) {
    if (note.id !== selectedEntryId) {
      if (!canLeave()) return;
      onNavigateToEntry?.(note);
    }
    if (thread) onOpenThread(note.id);
    show(thread || note.isDraft ? 'chat' : 'summary');
  }
  const [growth, setGrowth] = useState<GrowthView | null>(null);
  const [question, setQuestion] = useState('');
  const local = process.env.NEXT_PUBLIC_STORAGE_BACKEND === 'local';
  function show(mode: 'chat' | 'summary') {
    setEntriesOpen(false);
    setGrowth(null);
    setViewMode(mode);
  }
  const entryKind = selectedEntry ? getEntryKind(selectedEntry) : undefined;
  const initialConversation = useMemo(
    () => getInitialConversation(isDraftSelected, isConversationEntrySelected, selectedEntry),
    [isDraftSelected, isConversationEntrySelected, selectedEntry]
  );
  const onDraftSaveWrapper = useMemo(
    () => createDraftSaveWrapper(handleSaveDraft, initialConversation),
    [handleSaveDraft, initialConversation]
  );

  return (
    <div className="min-w-0 min-h-0 flex-1 flex flex-col bg-background">
      <JournalHeader />
      {entriesOpen && <div className="min-h-0 flex-1 overflow-y-auto">
        <EntriesPage selectedDate={selectedDate} selectedEntryId={selectedEntryId}
          isSaving={isSaving} handleDeleteDraft={handleDeleteDraft} onOpen={openNote}
          onNew={date => { if (canLeave()) { onNew(date); show('summary'); } }}
          onTemplate={(template, date) => { if (canLeave()) { onTemplate(template, date); show('chat'); } }} />
      </div>}
      {growth && <div key={growth} className="min-h-0 flex-1 overflow-y-auto">
        <JournalGrowth view={growth} selectedId={selectedEntryId}
          open={note => openNote(note)}
          ask={text => { setQuestion(text); show('chat'); }} />
      </div>}
      <QuestionContext.Provider value={{ question, setQuestion }}>
      <div className="flex-1 min-h-0 overflow-y-auto" hidden={!!growth || entriesOpen}>
        <div className={cn("max-w-5xl mx-auto p-2 sm:p-5 lg:p-8 w-full",
          shouldShowChat && "flex h-full min-h-0 flex-col")}>
          {shouldShowTabs && (
            <div className="mb-4 sm:mb-5 lg:mb-6 flex items-center justify-center">
              <JournalViewTabs
                viewMode={viewMode}
                onViewModeChange={setViewMode}
                className="w-full sm:w-auto"
                entryKind={entryKind}
              />
            </div>
          )}
          <div className={getCardClassName(shouldShowTabs, shouldShowChat)}>
            <div
              key={viewMode}
              className={cn(
                "flex-1 flex flex-col overflow-hidden",
                "transition-opacity duration-200 ease-in-out"
              )}
              {...(shouldShowTabs && {
                role: "tabpanel",
                id: shouldShowChat ? "chat-panel" : "summary-panel",
                'aria-labelledby': shouldShowChat ? "chat-tab" : "summary-tab",
              })}
            >
              {shouldShowChat ? (
                <ChatContent
                  onSummarize={onSummarize}
                  isGeneratingSummary={isGeneratingSummary}
                  dateKey={dateKey}
                  onDraftSaveWrapper={onDraftSaveWrapper}
                  handleDeleteDraft={handleDeleteDraft}
                  initialConversation={initialConversation}
                  setViewMode={setViewMode}
                  selectedEntry={selectedEntry}
                  recentEntries={recentEntries}
                />
              ) : (
                <EntryContent
                  selectedDate={selectedDate}
                  content={content}
                  title={title}
                  onContentChange={onContentChange}
                  onSave={onSave}
                  onDelete={onDelete}
                  onChangeDate={onChangeDate}
                  isSaving={isSaving}
                  lastSavedAt={lastSavedAt}
                  saveError={saveError}
                  selectedEntryId={selectedEntryId}
                  selectedEntry={selectedEntry}
                  selectedEntryData={selectedEntryData}
                  recentEntries={recentEntries}
                  onNavigateToEntry={onNavigateToEntry}
                  onLinksUpdated={onLinksUpdated}
                />
              )}
            </div>
          </div>
        </div>
      </div>
      </QuestionContext.Provider>
      <JournalBottomBar
        growth={growth}
        onGrowth={local ? view => { setEntriesOpen(false); setGrowth(view); } : undefined}
        onViewModeChange={show}
        entriesOpen={entriesOpen}
        onEntries={() => { setGrowth(null); setEntriesOpen(true); }}
        shouldShowChat={shouldShowChat}
      />
    </div>
  );
}
