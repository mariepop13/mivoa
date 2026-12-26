'use client';

import { Link2 } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { DraftDeleteButton } from '@/components/draft-delete-button';
import { cn } from '@/lib/utils';
import type { JournalEntryData } from '@/hooks/use-journal-entries';
import { getEntryKind } from '@/utils/entry-kind';
import { useTranslation } from '@/hooks/use-translation';
import { handleEntryClick } from './utils';

interface EntryListItemProps {
  entry: JournalEntryData & { id: string };
  selectedEntryId: string | null;
  formatEntryTime: (entry: JournalEntryData & { id: string }) => string;
  t: (key: string) => string;
  isSelectionMode: boolean | undefined;
  selectedIds?: Set<string>;
  onEntrySelect: (entryId: string) => void;
  onToggleSelection?: (draftId: string) => void;
  onDeleteDraft?: (draftId: string, draftData: JournalEntryData & { id: string }) => void;
  isDeleting?: boolean;
  deletedDraftIds?: Set<string>;
  draftToDelete?: (JournalEntryData & { id: string }) | null;
  onDeleteClick: (entry: JournalEntryData & { id: string }) => void;
}

function formatDay(day: string, language: string): string {
  const date = new Date(`${day}T12:00:00`);
  if (Number.isNaN(date.getTime())) return day;
  return date.toLocaleDateString(language === 'fr' ? 'fr-CA' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
}

function entryPreview(entry: JournalEntryData): string {
  const first = entry.conversationHistory?.find(message => message.role === 'user');
  const passage = first?.threadSources?.[0]?.passage;
  const text = passage || entry.content || first?.content || '';
  const compact = text.trim().replace(/\s+/g, ' ');
  return compact.length > 150 ? `${compact.slice(0, 149)}…` : compact;
}

function MoodChips({ entry }: { entry: JournalEntryData }) {
  const moods = Array.from(new Set(entry.moods?.filter(mood => typeof mood === 'string' && mood.trim())));
  if (!moods.length) return null;
  return (
    <span className="mt-3 flex min-w-0 flex-wrap gap-1.5">
      {moods.map(mood => (
        <span key={mood} className="max-w-full rounded-full bg-[#ecefe3] px-2.5 py-1 text-xs font-medium text-[#36442f] dark:bg-[#303c30] dark:text-[#dcead6]">
          {entry.moodEmojis?.[mood] && <span aria-hidden="true">{entry.moodEmojis[mood]} </span>}
          {mood}
        </span>
      ))}
    </span>
  );
}

function EntryDetails({ entry, formatEntryTime, t }: Pick<EntryListItemProps, 'entry' | 'formatEntryTime' | 't'>) {
  const { language } = useTranslation();
  const kind = getEntryKind(entry);
  const preview = entryPreview(entry);
  const links = entry.linkedEntryIds?.length ?? 0;
  const time = formatEntryTime(entry);
  return (
    <>
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#74513b] dark:text-[#e6b99d]">
        <time dateTime={entry.date}>{formatDay(entry.date, language)}</time>
        {time && <span className="tabular-nums">{time}</span>}
        <span className="rounded-md bg-[#f6e4d4] px-2 py-1 capitalize text-[#773e23] dark:bg-[#4c3124] dark:text-[#ffd9bd]">
          {t(kind === 'text' ? 'entry' : kind)}
        </span>
        {links > 0 && (
          <span className="inline-flex items-center gap-1" aria-label={`${links} ${links === 1 ? t('linkedEntry') : t('linkedEntries')}`}>
            <Link2 className="size-3.5" aria-hidden="true" />{links}
          </span>
        )}
      </span>
      <span className="mt-2 block text-base font-semibold leading-snug">
        {entry.subjectEmoji && <span aria-hidden="true">{entry.subjectEmoji} </span>}
        {entry.title?.trim() || entry.conversationHistory?.find(message => message.threadSources?.length)?.threadSources?.[0]?.title || t('libraryUntitled')}
      </span>
      {preview && <span className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-[#59463a] dark:text-[#dfd0c5]">{preview}</span>}
      <MoodChips entry={entry} />
    </>
  );
}

export function EntryListItem(props: EntryListItemProps): React.JSX.Element {
  const { entry, selectedEntryId, formatEntryTime, t, isSelectionMode = false, selectedIds, onEntrySelect,
    onToggleSelection, onDeleteDraft, isDeleting, deletedDraftIds, draftToDelete, onDeleteClick } = props;
  const isDraft = getEntryKind(entry) === 'draft';
  const selected = isSelectionMode ? selectedIds?.has(entry.id) ?? false : selectedEntryId === entry.id;
  return (
    <div className={cn(
      'flex min-w-0 items-start gap-2 rounded-2xl border p-3.5 text-foreground shadow-sm transition-colors',
      'focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1',
      selected ? 'border-[#aa5c36] bg-[#fff0e3] dark:border-[#dd966c] dark:bg-[#36261d]'
        : 'border-border bg-card hover:border-[#b57b5a] dark:hover:border-[#d49973]',
      deletedDraftIds?.has(entry.id) && 'pointer-events-none opacity-0'
    )}>
      {isSelectionMode && isDraft && (
        <Checkbox checked={selected} aria-label={entry.title || `${t('draft')} ${formatEntryTime(entry)}`}
          onCheckedChange={() => onToggleSelection?.(entry.id)} onClick={event => event.stopPropagation()} />
      )}
      <button type="button" disabled={isSelectionMode && !isDraft} aria-pressed={selected}
        onClick={() => handleEntryClick(isSelectionMode, isDraft, entry.id, onEntrySelect, onToggleSelection)}
        className="min-w-0 flex-1 self-stretch text-left [overflow-wrap:anywhere] focus-visible:outline-none">
        <EntryDetails entry={entry} formatEntryTime={formatEntryTime} t={t} />
      </button>
      {isDraft && onDeleteDraft && !isSelectionMode && (
        <DraftDeleteButton onClick={() => onDeleteClick(entry)} isLoading={isDeleting && draftToDelete?.id === entry.id}
          disabled={isDeleting} variant="ghost" size="icon" className="size-11 shrink-0" aria-label={t('deleteDraft')} />
      )}
    </div>
  );
}
