'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { useStorage } from '@/repositories/storage-provider';
import { LocalStorageBackend } from '@/repositories/local-storage-backend';
import { downloadBackup, missingEntries, parseBackup } from '@/repositories/journal-backup';
import type { Entry } from '@/repositories/types';
import { Button } from './ui/button';

function useBackup() {
  const { backend } = useStorage();
  const { language, t } = useTranslation();
  const [preview, setPreview] = useState<ReturnType<typeof parseBackup> | null>(null);
  const [status, setStatus] = useState('');
  const [reading, setReading] = useState(false);


  const read = async (file: File) => {
    setReading(true);
    setStatus('');
    setPreview(null);
    try {
      setPreview(parseBackup(await file.text()));
    } catch {
      setStatus(t('libraryInvalid'));
    } finally {
      setReading(false);
    }
  };

  const restore = (additions: Entry[]) => {
    if (!(backend instanceof LocalStorageBackend)) return;
    try {
      const count = backend.restoreMissing(additions);
      setPreview(null);
      setStatus(`${t('librarySaved')  } · ${  count}`);
    } catch {
      setStatus(t('libraryFailure'));
    }
  };

  return { language, t, preview, setPreview, status, setStatus, reading, read, restore };
}

export function LocalBackup({ entries }: { entries: Entry[] }): React.JSX.Element {
  const { language, t, preview, setPreview, status, setStatus, reading, read, restore } = useBackup();
  const additions = preview ? missingEntries(preview.entries, entries) : [];
  return <div className="space-y-5 text-sm">
    <div className="rounded-lg bg-muted p-4">
      <p className="mb-3">{t('libraryCount')} · {entries.length}</p>
      <Button disabled={!entries.length} className="w-full" onClick={() => {
        setStatus('');
        try { downloadBackup(entries); } catch { setStatus(t('libraryFailure')); }
      }}><Download className="mr-2 h-4 w-4" />{t('libraryDownload')}</Button>
    </div>
    <label className="block font-medium">{t('libraryRestore')}
      <input type="file" accept=".json,application/json" disabled={reading}
        className="mt-2 w-full rounded-lg border p-3 text-xs"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void read(file);
        }} />
    </label>
    {preview && <section className="space-y-2">
      <p>{new Date(preview.savedAt).toLocaleString(language)}</p>
      <p>{t('libraryAvailable')} · {additions.length}</p>
      <p>{t('libraryKept')} · {preview.entries.length - additions.length}</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!additions.length} onClick={() => restore(additions)}>{t('libraryConfirm')}</Button>
        <Button variant="outline" onClick={() => setPreview(null)}>{t('cancel')}</Button>
      </div>
    </section>}
    <p role="status">{reading ? t('loading') : status}</p>
  </div>;
}
