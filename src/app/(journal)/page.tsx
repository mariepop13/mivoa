'use client';

import { useState, useEffect, useContext, useCallback } from 'react';
import { format } from 'date-fns';
import { JournalMainContent } from '@/components/journal-main-content';
import { JournalLoadingState } from '@/components/journal-loading-state';
import { TemplatePromptDialog } from '@/components/template-prompt-dialog';
import { FirebaseContext } from '@/firebase';
import { useTranslation } from '@/hooks/use-translation';
import { useThreadSourceLink } from '@/hooks/use-thread-source-link';
import { useJournalEntries } from '@/hooks/use-journal-entries';
import { useJournalAuth } from '@/hooks/use-journal-auth';
import { useJournalHandlers } from '@/hooks/use-journal-handlers';
import { useTemplateConversation } from '@/hooks/use-template-conversation';
import { parseEntryDate } from '@/utils/entry-linking-utils';
import type { EntryTemplate } from '@/hooks/use-entry-templates';
import type { JournalEntryData } from '@/hooks/use-journal-entries';

const DATE_KEY_FORMAT = 'yyyy-MM-dd';

interface UseJournalEffectsParams {
  selectedDate: Date;
  setContent: (content: string) => void;
  setTitle: (title: string) => void;
  selectedEntryData: JournalEntryData | null;
}

function useJournalEffects({
  selectedDate,
  setContent,
  setTitle,
  selectedEntryData,
}: UseJournalEffectsParams): void {
  useEffect(() => {
    setContent('');
    setTitle('');
  }, [selectedDate, setContent, setTitle]);

  useEffect(() => {
    if (selectedEntryData && selectedEntryData.content !== undefined) {
      setContent(selectedEntryData.content || '');
      setTitle(selectedEntryData.title || '');
    }
  }, [selectedEntryData, setContent, setTitle]);
}

function buildMainContentProps({
  selectedDate,
  journalEntries,
  handlers,
  handleNavigateToEntry,
  handleLinksUpdated,
  linksVersion,
}: {
  selectedDate: Date;
  journalEntries: ReturnType<typeof useJournalEntries>;
  handlers: ReturnType<typeof useJournalHandlers>;
  handleNavigateToEntry: (entry: JournalEntryData & { id: string }) => void;
  handleLinksUpdated: () => void;
  linksVersion: number;
}) {
  return {
    entry: {
      selectedDate,
      selectedEntryId: journalEntries.selectedEntryId,
      selectedEntry: journalEntries.selectedEntry,
      selectedEntryData: journalEntries.selectedEntryData,
      content: journalEntries.content,
      title: journalEntries.title,
      recentEntries: journalEntries.recentEntries,
      linksVersion,
    },
    actions: {
      onContentChange: handlers.handleContentChange,
      onSave: handlers.handleSave,
      onDelete: journalEntries.handleDelete,
      onChangeDate: journalEntries.changeEntryDate,
      onNavigateToEntry: handleNavigateToEntry,
      onLinksUpdated: handleLinksUpdated,
    },
    save: {
      isSaving: journalEntries.isSaving,
      lastSavedAt: journalEntries.lastSavedAt,
      saveError: journalEntries.saveError,
    },
    conversation: {
      isGeneratingSummary: journalEntries.isGeneratingSummary,
      onSummarize: journalEntries.handleSummarizeConversation,
      handleSaveDraft: journalEntries.handleSaveDraft,
      handleDeleteDraft: journalEntries.handleDeleteDraft,
      conversationEntryForDate: journalEntries.conversationEntryForDate,
    },
    dateKey: format(selectedDate, DATE_KEY_FORMAT),
  };
}

function JournalApp(): React.JSX.Element {
  const authState = useJournalAuth();
  const [threadRequest, setThreadRequest] = useState<{ id: string; mode?: 'chat' | 'summary' } | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTemplate, setSelectedTemplate] = useState<EntryTemplate | null>(null);
  const [isPromptDialogOpen, setIsPromptDialogOpen] = useState(false);

  const journalEntries = useJournalEntries({ selectedDate, onDateChange: setSelectedDate });
  const {
    setContent,
    setTitle,
    setSelectedEntryId,
    selectedEntryData,
  } = journalEntries;

  useThreadSourceLink(setSelectedDate, setSelectedEntryId);

  const { createConversationFromPrompt } = useTemplateConversation({
    selectedDate,
    onSuccess: (draftId) => {
      setSelectedEntryId(draftId);
    },
    onError: (error) => {
      console.error('Failed to create conversation:', error);
    },
  });

  useJournalEffects({
    selectedDate,
    setContent,
    setTitle,
    selectedEntryData,
  });

  const handlers = useJournalHandlers({
    journalEntries,
  });

  const handleDateChange = useCallback((date: Date) => {
    setSelectedDate(date);
    setSelectedEntryId(null);
  }, [setSelectedEntryId]);

  const handleTemplateSelect = useCallback((template: EntryTemplate) => {
    setSelectedTemplate(template);
    setIsPromptDialogOpen(true);
  }, []);

  const handleUsePrompt = useCallback(
    async (prompt: string) => {
      await createConversationFromPrompt(prompt);
    },
    [createConversationFromPrompt]
  );

  const handleNavigateToEntry = useCallback((entry: JournalEntryData & { id: string }) => {
    setSelectedDate(parseEntryDate(entry.date));
    setSelectedEntryId(entry.id);
  }, [setSelectedEntryId]);

  const [linksVersion, setLinksVersion] = useState(0);

  const handleLinksUpdated = useCallback(() => {
    setLinksVersion((v) => v + 1);
  }, []);

  if (authState.authLoading) {
    return <JournalLoadingState />;
  }

  const mainContentProps = buildMainContentProps({
    selectedDate,
    journalEntries,
    handlers,
    handleNavigateToEntry,
    handleLinksUpdated,
    linksVersion,
  });

  return (
    <main className="min-h-dvh bg-background">
      <div className="flex h-dvh relative">
        <JournalMainContent {...mainContentProps} threadRequest={threadRequest}
          onOpenThread={id => setThreadRequest({ id })}
          onNew={date => {
            handleDateChange(date);
            setContent('');
            setTitle('');
            setThreadRequest({ id: '', mode: 'summary' });
          }}
          onTemplate={(template, date) => {
            handleDateChange(date);
            handleTemplateSelect(template);
          }} />
      </div>
      <TemplatePromptDialog
        open={isPromptDialogOpen}
        onOpenChange={setIsPromptDialogOpen}
        template={selectedTemplate}
        onUsePrompt={handleUsePrompt}
      />
    </main>
  );
}

export default function HomePage(): React.JSX.Element {
  const firebaseContext = useContext(FirebaseContext);
  const { t } = useTranslation();
  const isLocalMode = process.env.NEXT_PUBLIC_STORAGE_BACKEND === 'local';

  if (!isLocalMode && !firebaseContext?.areServicesAvailable) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="text-center max-w-md px-4">
          <h1 className="text-2xl font-headline font-bold mb-4">
            {t('firebaseConfigurationRequired')}
          </h1>
          <p className="text-muted-foreground mb-4">
            {t('firebaseConfigurationDescription')}{' '}
            <code className="bg-muted px-2 py-1 rounded text-sm">{t('envFile')}</code>{' '}
            {t('file')}
          </p>
          <div className="text-sm text-muted-foreground space-y-1">
            <p>{t('requiredVariables')}</p>
            <ul className="list-disc list-inside space-y-1 text-left">
              <li>NEXT_PUBLIC_FIREBASE_API_KEY</li>
              <li>NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN</li>
              <li>NEXT_PUBLIC_FIREBASE_PROJECT_ID</li>
              <li>NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID</li>
              <li>NEXT_PUBLIC_FIREBASE_APP_ID</li>
            </ul>
          </div>
        </div>
      </main>
    );
  }

  return <JournalApp />;
}
