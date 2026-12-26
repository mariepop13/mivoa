import { useEffect, useState } from 'react';
import { useStorage } from '@/repositories/storage-provider';
import type { Entry } from '@/repositories/types';

export function useThreadEntries(): Entry[] {
  const { backend, user } = useStorage();
  const [snapshot, setSnapshot] = useState<{ owner: string; entries: Entry[] } | null>(null);
  useEffect(() => {
    if (!backend || !user) return undefined;
    let active = true;
    const unsubscribe = backend.subscribeToAllEntries((entries) => {
      if (active) setSnapshot({ owner: user.uid, entries });
    });
    return () => { active = false; unsubscribe(); };
  }, [backend, user]);
  if (!user || snapshot?.owner !== user.uid) return [];
  return snapshot.entries.filter((entry) => !entry.isDraft && entry.content.trim());
}
