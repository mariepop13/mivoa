import { useEffect } from 'react';
import { useStorage } from '@/repositories/storage-provider';
import { parseEntryDate } from '@/utils/entry-linking-utils';

export function useThreadSourceLink(setDate: (date: Date) => void, selectEntry: (id: string) => void): void {
  const { backend, user } = useStorage();
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('entry');
    if (!id || !backend || !user) return;
    let active = true;
    backend.getEntries([id]).then((entries) => {
      if (!active || !entries[0]) return;
      setDate(parseEntryDate(entries[0].date));
      selectEntry(entries[0].id);
    }).catch(() => { selectEntry(''); });
    return () => { active = false; };
  }, [backend, user, setDate, selectEntry]);
}
