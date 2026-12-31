'use client';

import { useContext, useId, useState, useSyncExternalStore } from 'react';
import { LanguageContext } from '@/context/LanguageContext';
import { useTranslation } from '@/hooks/use-translation';
import { readRecallOptIn, recallOptInSupported, recallTrialAvailable, setRecallOptIn, watchRecallOptIn } from '@/lib/recall-preference';

const serverOff = () => false;

export function RecallOptIn(): React.JSX.Element | null {
  const { t } = useTranslation();
  const { language } = useContext(LanguageContext);
  const checked = useSyncExternalStore(watchRecallOptIn, readRecallOptIn, serverOff);
  const [failed, setFailed] = useState(false);
  const description = useId();
  if (!recallTrialAvailable()) return null;
  return <div className="space-y-2 rounded-lg border bg-card p-3">
    <label className="flex items-center justify-between gap-3 font-medium">
      {t('recallTrialTitle')}
      <input type="checkbox" className="size-5 shrink-0" checked={checked} disabled={!recallOptInSupported(language)}
        aria-describedby={description} onChange={event => {
          try { setRecallOptIn(event.target.checked); setFailed(false); } catch { setFailed(true); }
        }} />
    </label>
    <p id={description} className="text-sm text-muted-foreground">{t('recallTrialHelp')}</p>
    {failed && <p role="alert">{t('memoryFailed')}</p>}
  </div>;
}
