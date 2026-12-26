'use client';

import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from '@/hooks/use-translation';
import { useSettings } from '@/repositories/storage-provider';
import { watchBudget } from '@/lib/memory-budget';
import { usage, vectorModel } from '@/lib/memory-vectors';
import { emptyIndex, observeIndex, readIndex, storeIndex, type ConceptState } from '@/lib/memory-index';
import { Button } from './ui/button';

function observe(change: () => void) {
  const stopIndex = observeIndex(change);
  const stopBudget = watchBudget(change);
  return () => { stopIndex(); stopBudget(); };
}
const snapshot = () => {
  try { return JSON.stringify({ ...readIndex(), ...usage() }); }
  catch { return JSON.stringify({ ...emptyIndex, failed: true, spent: 0, limit: 0, usd: 0, unknown: 0 }); }
};
const server = () => JSON.stringify({ ...emptyIndex, spent: 0, calls: 0, usd: 0, unknown: 0 });

export function HybridControls({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  const { data } = useSettings();
  const state = JSON.parse(useSyncExternalStore(observe, snapshot, server)) as ConceptState & ReturnType<typeof usage>;
  const [error, setError] = useState(false);
  const model = vectorModel;
  const supported = typeof navigator !== 'undefined' && !!navigator.locks;
  const update = (next: ConceptState) => {
    try { storeIndex(next); setError(false); } catch { setError(true); }
  };
  return <details className="min-w-0 rounded-lg border bg-card p-3 text-sm [overflow-wrap:anywhere]">
    <summary className="cursor-pointer font-medium">{t('hybrid')} · {state.records.filter(row => row.parts.some(p => p.vector)).length} · {t(state.automatic ? 'hybridOn' : 'hybridOff')}</summary>
    <div className="mt-3 grid gap-2">
      <p>{t('hybridHelp')}</p>
      <p>{t('hybridModel')} {model}</p>
      <p role="status">{t('hybridBudget')} {state.spent}/{state.limit}</p>
      <p>{t('hybridCost')} {state.usd.toFixed(6)} USD</p>
      {state.unknown > 0 && <p>{t('hybridUnknown')} {state.unknown}</p>}
      {(error || state.failed) && <p role="alert">{t('hybridFailed')}</p>}
      {!supported && <p>{t('hybridUnsupported')}</p>}
      {state.automatic
        ? <Button variant="outline" onClick={() => update({ ...readIndex(), batch: '', automatic: false })}>{t('hybridStop')}</Button>
        : <Button variant="outline" className="h-auto whitespace-normal" disabled={!enabled || !supported || !data?.openRouterApiKey}
            onClick={() => update({ ...readIndex(), automatic: true, model, batch: crypto.randomUUID(), failed: false })}>
            {t('hybridStart')}
          </Button>}
      {(state.records.length > 0 || state.batch || state.failed) &&
        <Button variant="ghost" className="h-auto whitespace-normal" onClick={() => update(emptyIndex)}>{t('hybridClear')}</Button>}
    </div>
  </details>;
}
