import { recallProfile } from './recall-profiles';

const KEY = 'mivoa:prototype:journal-recall';
const EVENT = 'mivoa:recall-preference';

export function recallTrialAvailable(): boolean {
  return process.env.NEXT_PUBLIC_MIVOA_JOURNAL_TRIAL === '1';
}

export function recallOptInSupported(language: string): boolean {
  if (!recallTrialAvailable() || !recallProfile(language)) return false;
  try {
    const preferred = localStorage.getItem('mivoa-language');
    return preferred === null || Boolean(recallProfile(preferred));
  } catch { return false; }
}

export function readRecallOptIn(): boolean {
  try {
    return recallTrialAvailable() && localStorage.getItem(KEY) === '1';
  } catch { return false; }
}

export function setRecallOptIn(enabled: boolean): void {
  if (!recallTrialAvailable()) return;
  if (enabled) localStorage.setItem(KEY, '1');
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(EVENT));
}

export function watchRecallOptIn(change: () => void): () => void {
  window.addEventListener(EVENT, change);
  window.addEventListener('storage', change);
  return () => {
    window.removeEventListener(EVENT, change);
    window.removeEventListener('storage', change);
  };
}
