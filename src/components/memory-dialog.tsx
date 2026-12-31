'use client';

import { BudgetAlert } from './budget-dialog';
import { RecallOptIn } from './recall-opt-in';
import { HybridControls } from './hybrid-controls';
import { useState, useSyncExternalStore } from 'react';
import { BookOpen, CirclePause, Sparkles } from 'lucide-react';
import type { MemoryRef } from '@/ai/types/chat';
import { readMemorySettings, saveMemorySettings, watchMemory } from '@/lib/local-memory';
import { LocalStorageBackend } from '@/repositories/local-storage-backend';
import { useAllEntries, useStorage } from '@/repositories/storage-provider';
import { useTranslation } from '@/hooks/use-translation';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog';
import { Button } from './ui/button';

const snapshot = () => JSON.stringify(readMemorySettings());
const server = () => '{"enabled":false,"excluded":[]}';

function useMemory() {
  return JSON.parse(useSyncExternalStore(watchMemory, snapshot, server)) as ReturnType<typeof readMemorySettings>;
}

function Records({ refs }: { refs?: MemoryRef[] }) {
  const { t } = useTranslation();
  const { data } = useAllEntries();
  const [query, setQuery] = useState('');
  const settings = useMemory();
  const [failed, setFailed] = useState(false);
  const update = (next: typeof settings) => {
    try { saveMemorySettings(next); setFailed(false); } catch { setFailed(true); }
  };
  const filter = query.trim().toLocaleLowerCase();
  const entries = (data ?? []).filter(e => !e.isDraft && e.content?.trim() && (refs
    ? refs.some(ref => ref.id === e.id && ref.updatedAt === e.updatedAt)
    : [e.title, e.date, e.content].some(value => value?.toLocaleLowerCase().includes(filter))));

  return <>
    {!refs && <>
      <label className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3 font-medium">
        {t('memoryAuto')}
        <input type="checkbox" className="size-5 shrink-0" checked={settings.enabled}
          onChange={event => update({ ...settings, enabled: event.target.checked })} />
      </label>
      <RecallOptIn />
      <HybridControls enabled={settings.enabled} />
      <input type="search" aria-label={t('memorySearch')} placeholder={t('memorySearch')} value={query}
        onChange={event => setQuery(event.target.value)}
        className="min-w-0 rounded-md border bg-background p-2 placeholder:text-muted-foreground" />
      <p className="text-sm">{t('memoryExclude')} · {settings.excluded.length}</p>
    </>}
    {failed && <p role="alert">{t('memoryFailed')}</p>}
    {refs && entries.length < refs.length && <p className="text-sm">{t('memoryChanged')}</p>}
    {!refs && !entries.length && <p className="text-sm">{t('memoryEmpty')}</p>}
    <div className="max-h-[38dvh] min-w-0 divide-y overflow-y-auto">
      {entries.map(entry => {
        const excluded = settings.excluded.includes(entry.id);
        const ref = refs?.find(item => item.id === entry.id);
        return <div key={entry.id} className="space-y-2 py-3 text-sm [overflow-wrap:anywhere]">
          <label className="flex min-h-10 cursor-pointer items-center gap-3">
            <input type="checkbox" className="size-5 shrink-0" checked={excluded}
              aria-label={`${t('memoryExcludeOne')} ${entry.title || entry.date}`}
              onChange={() => update({ ...settings, excluded: excluded
                ? settings.excluded.filter(id => id !== entry.id) : [...settings.excluded, entry.id] })} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{entry.title || entry.content.slice(0, 64)}</span>
              {entry.date}
            </span>
            <span className="text-xs">{t(excluded ? 'memoryExcluded' : 'memoryExcludeOne')}</span>
          </label>
          {ref && <blockquote className="whitespace-pre-wrap border-l-2 border-primary pl-3">
            {entry.content.slice(ref.start, ref.start + ref.length)}
          </blockquote>}
        </div>;
      })}
    </div>
  </>;
}

export function MemoryDialog({ refs, manual }: { refs?: MemoryRef[]; manual?: boolean }) {
  const { backend } = useStorage();
  const { t } = useTranslation();
  const { enabled } = useMemory();
  const [open, setOpen] = useState(false);
  if (!(backend instanceof LocalStorageBackend)) return null;
  const Icon = refs ? BookOpen : enabled && !manual ? Sparkles : CirclePause;
  const label = refs ? `${t('memoryUsed')} (${refs.length})` : t(manual ? 'memoryManual' : enabled ? 'memoryOn' : 'memoryOff');
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button variant="outline" className="h-auto min-h-9 max-w-full gap-1 whitespace-normal px-2 py-1.5 text-xs text-foreground">
        <Icon className="size-4 shrink-0" aria-hidden />{label}
      </Button>
    </DialogTrigger>
    {!refs && enabled && !manual && <BudgetAlert />}
    {!refs && enabled && !manual && <span className="order-last text-xs text-muted-foreground [@media(max-height:500px)]:sr-only">{t('memoryNotice')}</span>}
    <DialogContent className="max-w-lg gap-3 p-4 text-foreground sm:p-6">
      <DialogTitle className="pr-7">{t(refs ? 'memoryUsed' : 'memoryAuto')}</DialogTitle>
      <DialogDescription>{t(refs ? 'memoryUsedHelp' : 'memoryHelp')}</DialogDescription>
      {manual && <p className="text-sm">{t('memoryManualHelp')}</p>}
      {open && <Records refs={refs} />}
      <Button variant="outline" onClick={() => setOpen(false)}>{t('memoryDone')}</Button>
    </DialogContent>
  </Dialog>;
}
