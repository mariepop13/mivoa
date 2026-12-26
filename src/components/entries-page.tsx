'use client';

import { useMemo, useState } from 'react';
import { CalendarDays, FileText, List, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { useAllEntries } from '@/repositories/storage-provider';
import { useDraftDeletion } from '@/hooks/use-draft-deletion';
import { emptySearch, facets, findEntries, type JournalSearch } from '@/lib/journal-library';
import { getEntryKind, type EntryKind } from '@/utils/entry-kind';
import type { Entry } from '@/repositories/types';
import type { EntryTemplate } from '@/hooks/use-entry-templates';
import { parseEntryDate } from '@/utils/entry-linking-utils';
import { formatEntryTime } from '@/utils/journal-utils';
import { EntriesList } from './journal-sidebar/entries-list';
import { DraftBulkActions } from './draft-bulk-actions';
import { TemplatesDialog } from './templates-dialog';
import { EntriesCalendar } from './entries-calendar';
import { JournalLibrary } from './journal-library';
import { Footer } from './Footer';
import { ExportImportMenu } from './export-import-menu';
import { cn } from '@/lib/utils';

export interface EntriesPageProps {
  selectedDate: Date;
  selectedEntryId: string | null;
  isSaving: boolean;
  onOpen: (entry: Entry, thread: boolean) => void;
  onNew: (date: Date) => void;
  onTemplate: (template: EntryTemplate, date: Date) => void;
  handleDeleteDraft: (id: string) => Promise<void>;
}

const control = 'flex min-h-11 items-center justify-center gap-2 rounded-xl border bg-card px-3 text-sm font-medium hover:bg-muted';
const field = 'mt-1 block h-11 w-full min-w-0 rounded-lg border bg-background px-2 text-base';
type Kind = 'all' | EntryKind;

function Filters({ data, query, update, kind, choose }: {
  data: Entry[]; query: JournalSearch; update: (q: JournalSearch) => void; kind: Kind; choose: (v: Kind) => void;
}) {
  const { t, language } = useTranslation();
  const fr = language === 'fr';
  return <div id="entry-filters" className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border bg-card p-3 text-sm sm:grid-cols-4">
    <label className="min-w-0">Type
      <select value={kind} className={field} onChange={e => choose(e.target.value as Kind)}>
        <option value="all">{fr ? 'Tous' : 'All'}</option>
        <option value="text">Journal</option>
        <option value="conversation">{fr ? 'Discussions' : 'Chats'}</option>
        <option value="draft">{fr ? 'Brouillons' : 'Drafts'}</option>
      </select>
    </label>
    {facets.map(key => <label key={key} className="min-w-0">{t(key)}
      <select className={field} value={query[key]} onChange={e => update({ ...query, [key]: e.target.value })}>
        <option value="">{fr ? 'Tout' : 'All'}</option>
        {[...new Set(data.flatMap(entry => entry[key] ?? []))].sort().map(v => <option key={v}>{v}</option>)}
      </select>
    </label>)}
  </div>;
}

function ViewSwitch({ calendar, onChange }: { calendar: boolean; onChange: (value: boolean) => void }) {
  const fr = useTranslation().language === 'fr';
  return <div className="flex rounded-xl border bg-muted p-1">
    {[false, true].map(value => {
      const Icon = value ? CalendarDays : List;
      const labels = fr ? ['Chronologie', 'Calendrier'] : ['Timeline', 'Calendar'];
      return <button key={String(value)} aria-pressed={calendar === value} onClick={() => onChange(value)}
        className={cn('flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium',
          calendar === value && 'bg-card text-orange-900 shadow-sm dark:text-orange-200')}>
        <Icon className="size-4" />{labels[Number(value)]}
      </button>;
    })}
  </div>;
}

function useCollection(data: Entry[]) {
  const [calendar, setCalendar] = useState(false);
  const [day, setDay] = useState<string | null>(null);
  const [query, update] = useState(emptySearch);
  const [kind, choose] = useState<Kind>('all');
  const [filters, setFilters] = useState(false);
  const matches = useMemo(() => findEntries(data, query).filter(e => kind === 'all' || getEntryKind(e) === kind),
    [data, query, kind]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of matches) map.set(e.date, (map.get(e.date) ?? 0) + 1);
    return map;
  }, [matches]);
  const entries = calendar && day ? matches.filter(e => e.date === day) : matches;
  const active = kind !== 'all' || Object.values(query).some(Boolean) || (calendar && day);
  function reset() { update(emptySearch); choose('all'); setDay(null); }
  return { calendar, setCalendar, day, setDay, query, update, kind, choose, filters, setFilters, counts, entries, active, reset };
}

export function EntriesPage(props: EntriesPageProps): React.JSX.Element {
  const { data, isLoading } = useAllEntries();
  const { t, language } = useTranslation();
  const fr = language === 'fr';
  const c = useCollection(data ?? []);
  const [templates, setTemplates] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(new Set<string>());
  const drafts = c.entries.filter(e => getEntryKind(e) === 'draft');
  const { deleteDraft, deleteDrafts, isDeleting } = useDraftDeletion({
    selectedDate: props.selectedDate, handleDeleteDraft: props.handleDeleteDraft,
  });
  const date = c.calendar && c.day ? parseEntryDate(c.day) : new Date();
  const busy = props.isSaving || isDeleting;
  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }
  function selectMode(value: boolean) { setSelecting(value); setSelected(new Set()); }
  return <div className="mx-auto w-full max-w-5xl space-y-4 px-3 py-4 text-foreground sm:px-6 sm:py-6">
    <div className="flex items-center justify-between">
      <h1 className="font-serif text-3xl tracking-tight">{t('bottomNavEntries')}</h1>
      <div className="flex items-center gap-1">
        <ExportImportMenu />
        <button type="button" className="flex min-h-11 items-center gap-1 rounded-xl bg-orange-900 px-3 text-sm font-medium text-white dark:bg-orange-200 dark:text-stone-950"
          disabled={busy || selecting} onClick={() => props.onNew(date)}>
          <Plus className="size-4" />{t('newEntry')}
        </button>
      </div>
    </div>
    <fieldset className="min-w-0 space-y-3" disabled={selecting}>
      <ViewSwitch calendar={c.calendar} onChange={c.setCalendar} />
      <div className="flex gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border bg-card px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input type="search" className="min-w-0 flex-1 bg-transparent py-2 text-base placeholder:text-muted-foreground"
            value={c.query.words} aria-label={t('searchEntries')} placeholder={fr ? 'Rechercher…' : 'Search…'}
            onChange={e => c.update({ ...c.query, words: e.target.value })} />
        </label>
        <button type="button" className={control} aria-expanded={c.filters} aria-controls="entry-filters" onClick={() => c.setFilters(!c.filters)}>
          <SlidersHorizontal className="size-4" />{fr ? 'Filtres' : 'Filters'}
        </button>
      </div>
      {c.filters && <Filters data={data ?? []} {...c} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span role="status" className="text-sm text-muted-foreground">
          {c.calendar && c.day && `${date.toLocaleDateString(language, { dateStyle: 'medium' })} · `}
          {c.entries.length} {t(c.entries.length === 1 ? 'entry' : 'entries')}
        </span>
        {c.active && <button className="flex min-h-9 items-center gap-1 text-sm underline" onClick={c.reset}>
          <X className="size-4" />{fr ? 'Réinitialiser' : 'Reset'}
        </button>}
        <button className="flex min-h-9 items-center gap-1 text-sm font-medium" onClick={() => setTemplates(true)}>
          <FileText className="size-4" />{t('templates')}
        </button>
      </div>
    </fieldset>
    <div className={cn('grid min-w-0 items-start gap-4', c.calendar && 'md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]')}>
      {c.calendar && <fieldset disabled={selecting} className="min-w-0">
        <EntriesCalendar day={c.day} counts={c.counts} onDay={c.setDay} />
      </fieldset>}
      <div className="min-w-0 space-y-3">
        {(drafts.length > 0 || selecting) && <DraftBulkActions drafts={drafts} selectedIds={selected}
          isSelectionMode={selecting} isDeleting={isDeleting} onSelectionModeChange={selectMode}
          onSelectAll={() => setSelected(new Set(selected.size === drafts.length ? [] : drafts.map(d => d.id)))}
          onDeleteSelected={async (ids, rows) => {
            if (!ids.length || !window.confirm(fr ? 'Supprimer les brouillons sélectionnés ?' : 'Delete selected drafts?')) return;
            await deleteDrafts(ids, rows);
            selectMode(false);
          }} />}
        {isLoading ? <p role="status">{t('loading')}</p> : c.active && !c.entries.length
          ? <p className="rounded-xl border bg-card p-5 text-sm">{fr ? 'Aucune entrée ne correspond.' : 'No matching entries.'}</p>
          : <EntriesList entries={c.entries} selectedEntryId={props.selectedEntryId} t={t}
            formatEntryTime={formatEntryTime} isDeleting={isDeleting} onDeleteDraft={deleteDraft}
            isSelectionMode={selecting} selectedIds={selected} onToggleSelection={toggle}
            onEntrySelect={id => {
              const note = c.entries.find(e => e.id === id);
              if (note) props.onOpen(note, false);
            }} />}
      </div>
    </div>
    <JournalLibrary disabled={busy || selecting} onOpen={props.onOpen} />
    <Footer compact />
    <TemplatesDialog open={templates} onOpenChange={setTemplates} onTemplateSelect={template => props.onTemplate(template, date)} />
  </div>;
}
