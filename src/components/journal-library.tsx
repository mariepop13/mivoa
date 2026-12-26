'use client';

import { useState } from 'react';
import { BookOpen, ChevronRight, HardDriveDownload, MessagesSquare, Search } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { useAllEntries, useStorage } from '@/repositories/storage-provider';
import { LocalStorageBackend } from '@/repositories/local-storage-backend';
import type { Entry } from '@/repositories/types';
import { emptySearch, facets, findEntries, listThreads, pastEntries, sourceTitles } from '@/lib/journal-library';
import { parseEntryDate } from '@/utils/entry-linking-utils';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { LocalBackup } from './local-backup';

const tools = {
  libraryPast: BookOpen, libraryThreads: MessagesSquare, librarySearch: Search, libraryBackup: HardDriveDownload,
};
type Tool = keyof typeof tools;
type OpenEntry = (entry: Entry, thread: boolean) => void;
type Section = { entries: Entry[]; open: OpenEntry };
const field = 'mt-1 w-full min-w-0 rounded-md border bg-background px-2 py-2 text-sm font-normal placeholder:text-muted-foreground';

function displayDate(date: string, language: string) {
  return parseEntryDate(date).toLocaleDateString(language, { dateStyle: 'long' });
}

function resultTitle(entry: Entry, sources: string, fallback: string) {
  return entry.title || sources || entry.conversationHistory?.find(m => m.role === 'user')?.content || entry.content.split('\n')[0] || fallback;
}

function Results({ entries, open, thread = false }: Section & { thread?: boolean }) {
  const { t, language } = useTranslation();
  const [limit, setLimit] = useState(20);
  return <div className="space-y-2">
    {entries.slice(0, limit).map(entry => {
      const sources = sourceTitles(entry).join(' · ');
      const last = entry.conversationHistory?.at(-1)?.content;
      const title = resultTitle(entry, sources, t('libraryUntitled'));
      return <button key={entry.id} onClick={() => open(entry, thread)}
        className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:border-primary hover:bg-muted">
        <span className="min-w-0 flex-1">
          <span className="text-xs text-muted-foreground">{displayDate(entry.date, language)}
            {entry.isDraft ? ` · ${  t('draft')}` : thread && ` · ${  t('summary')}`}</span>
          <span className="block truncate font-medium">{title}</span>
          {thread && sources && entry.title && <span className="block truncate text-xs">{t('librarySources')} · {sources}</span>}
          <span className="line-clamp-2 break-words text-sm text-muted-foreground">
            {(thread ? last : entry.content) || last}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0" />
      </button>;
    })}
    {entries.length > limit && <Button variant="outline" onClick={() => setLimit(limit + 20)}>
      {t('libraryMore')}
    </Button>}
  </div>;
}

function Memories({ entries, open }: Section) {
  const { language, t } = useTranslation();
  const today = new Date();
  return <div className="space-y-6">{[1, 12].map(months => {
    const { date, matches } = pastEntries(entries, today, months);
    return <section key={months}>
      <h3 className="mb-2 font-medium">{t(months === 1 ? 'libraryMonth' : 'libraryYear')}
        <span className="block text-sm font-normal text-muted-foreground">{displayDate(date, language)}</span>
      </h3>
      {matches.length ? <Results entries={matches} open={open} /> :
        <p className="rounded-lg bg-muted p-3 text-sm">{t('libraryNone')}</p>}
    </section>;
  })}</div>;
}

function Threads({ entries, open }: Section) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState('libraryAll');
  const threads = listThreads(entries);
  if (!threads.length) return <p>{t('libraryEmpty')}</p>;
  const results = threads.filter(entry => filter === 'libraryAll' || (entry.isDraft ? 'draft' : 'summary') === filter);
  return <>
    <div className="flex flex-wrap gap-1">
      {['libraryAll', 'draft', 'summary'].map(key => <Button key={key} size="sm"
        aria-pressed={filter === key} variant={filter === key ? 'default' : 'outline'}
        onClick={() => setFilter(key)}>{t(key)}</Button>)}
    </div>
    {results.length ? <Results entries={results} open={open} thread /> : <p>{t('libraryNoResults')}</p>}
  </>;
}

function SearchJournal({ entries, open }: Section) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(emptySearch);
  const results = findEntries(entries, query);
  const invalid = query.from && query.to && query.from > query.to;
  return <>
    <label className="text-sm font-medium">{t('libraryKeywords')}
      <input type="search" value={query.words} className={field} placeholder={t('searchEntries')}
        onChange={event => setQuery({ ...query, words: event.target.value })} />
    </label>
    <div className="grid gap-2 sm:grid-cols-3">
      {facets.map(key => <label key={key} className="min-w-0 text-sm font-medium">{t(key)}
        <select className={field} value={query[key]}
          onChange={event => setQuery({ ...query, [key]: event.target.value })}>
          <option value="">{t('libraryAny')}</option>
          {[...new Set(entries.flatMap(entry => entry[key] ?? []))].sort().map(value =>
            <option key={value} value={value}>{value}</option>)}
        </select>
      </label>)}
    </div>
    <div className="grid grid-cols-2 gap-2">
      {(['from', 'to'] as const).map(key => <label key={key} className="min-w-0 text-sm font-medium">
        {t(key === 'from' ? 'libraryFrom' : 'libraryTo')}
        <input type="date" value={query[key]} className={field}
          onChange={event => setQuery({ ...query, [key]: event.target.value })} />
      </label>)}
    </div>
    <div className="flex items-center justify-between">
      <span role="status" className="text-sm">{t('libraryCount')} · {results.length}</span>
      <Button variant="ghost" size="sm" onClick={() => setQuery(emptySearch)}>{t('libraryReset')}</Button>
    </div>
    {!results.length && <p>{t(invalid ? 'libraryInvalidRange' : 'libraryNoResults')}</p>}
    <Results entries={results} open={open} />
  </>;
}

function LibraryPanel({ tool, open }: { tool: Tool; open: OpenEntry }) {
  const { t } = useTranslation();
  const { data } = useAllEntries();
  if (!data) return <p>{t('loading')}</p>;
  if (tool === 'libraryBackup') return <LocalBackup entries={data} />;
  if (tool === 'libraryPast') return <Memories entries={data} open={open} />;
  if (tool === 'libraryThreads') return <Threads entries={data} open={open} />;
  return <SearchJournal entries={data} open={open} />;
}

export function JournalLibrary({ disabled, onOpen }: { disabled: boolean; onOpen: OpenEntry }): React.JSX.Element {
  const { t } = useTranslation();
  const { backend, user } = useStorage();
  const [tool, setTool] = useState<Tool | null>(null);
  const local = backend instanceof LocalStorageBackend;
  return <>
    <div className="grid grid-cols-2 gap-1 rounded-xl border bg-card p-2 sm:grid-cols-4">
      {(Object.keys(tools) as Tool[]).map(key => {
        if (key === 'libraryBackup' && !local) return null;
        const Icon = tools[key];
        return <button key={key} disabled={disabled} onClick={() => setTool(key)}
          className="flex flex-col items-center gap-1 rounded-md px-1 py-2 text-xs font-medium hover:bg-muted">
          <Icon aria-hidden className="h-4 w-4 text-primary" />{t(key)}
        </button>;
      })}
    </div>
    <Dialog open={Boolean(tool)} onOpenChange={visible => { if (!visible) setTool(null); }}>
      {tool && <DialogContent className="max-h-[88dvh] grid-cols-1 w-[94vw] max-w-xl overflow-y-auto rounded-xl">
        <DialogTitle>{t(tool)}</DialogTitle>
        <DialogDescription>{t(`${tool  }Help`)}</DialogDescription>
        {user && <LibraryPanel key={user.uid} tool={tool} open={(entry, thread) => {
          setTool(null);
          onOpen(entry, thread);
        }} />}
      </DialogContent>}
    </Dialog>
  </>;
}
