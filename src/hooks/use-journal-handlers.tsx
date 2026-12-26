import { useCallback } from 'react';
import type { useJournalEntries } from './use-journal-entries';

interface UseJournalHandlersParams {
  journalEntries: ReturnType<typeof useJournalEntries>;
}

interface UseJournalHandlersResult {
  handleContentChange: (newContent: string) => void;
  handleSave: () => Promise<void>;
}

export function useJournalHandlers({
  journalEntries,
}: UseJournalHandlersParams): UseJournalHandlersResult {
  const handleContentChange = useCallback(
    (newContent: string) => {
      journalEntries.setContent(newContent);
    },
    [journalEntries]
  );

  const handleSave = useCallback(async () => {
    try {
      if (journalEntries.selectedEntryId) {
        await journalEntries.saveEntry(journalEntries.content);
      } else {
        await journalEntries.createNewEntry(journalEntries.content);
      }
    } catch (error) {
      console.error('Error in handleSave:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to save entry';
      console.error('Save operation failed:', errorMessage);
    }
  }, [journalEntries]);

  return { handleContentChange, handleSave };
}
