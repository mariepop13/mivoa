'use client';

import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from '@/hooks/use-translation';
import { estimate, maximumLimit, setLimit, usage, watchBudget } from '@/lib/memory-budget';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

const snapshot = () => {
  try { return JSON.stringify(usage()); } catch { return 'null'; }
};
const server = () => 'null';
function useBudget() {
  return JSON.parse(useSyncExternalStore(watchBudget, snapshot, server)) as ReturnType<typeof usage> | null;
}

export function BudgetAlert() {
  const data = useBudget();
  const { t } = useTranslation();
  if (!data || data.spent < data.limit * 0.8) return null;
  return <p role="status" className="w-full rounded border bg-card px-2 py-1 text-xs font-medium text-foreground">
    {t(data.spent >= data.limit ? 'budgetFull' : 'budgetNear')} ({data.spent}/{data.limit})
  </p>;
}

function Period({ name, row }: { name: string; row: ReturnType<typeof usage>['today'] }) {
  const { t } = useTranslation();
  return <div className="rounded-md border bg-card p-3">
    <div className="flex flex-wrap justify-between gap-1 font-medium">
      <span>{name}</span><span>{row.spent} {t('budgetCalls')}</span>
    </div>
    <p>{row.usd.toFixed(6)} USD</p>
    {row.unknown > 0 && <p className="text-xs">{t('hybridUnknown')} {row.unknown}</p>}
  </div>;
}

export function BudgetDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (value: boolean) => void }) {
  const { t, language } = useTranslation();
  const data = useBudget();
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const value = draft ?? String(data?.limit ?? '');
  const valid = /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= maximumLimit;
  const price = estimate(Number(value)).toLocaleString(language, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  function save() {
    if (!valid) return;
    try { setLimit(Number(value)); setDraft(null); onOpenChange(false); }
    catch { setError(true); }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-md gap-3 p-4 text-sm text-foreground">
      <DialogTitle className="pr-7">{t('budgetTitle')}</DialogTitle>
      <DialogDescription>{t('budgetHelp')}</DialogDescription>
      {data && <>
        <label className="grid gap-1 font-medium">
          {t('budgetLimit')}
          <input type="number" inputMode="numeric" min={1} max={maximumLimit} value={value}
            aria-invalid={!valid} className="h-11 min-w-0 rounded-md border bg-background px-3 text-base"
            onChange={e => setDraft(e.target.value)} />
        </label>
        {valid ? <div aria-live="polite">
          <strong>{t('budgetEstimate')} {price} USD</strong>
          <p className="text-xs text-muted-foreground">{t('budgetBasis')}</p>
        </div> : <p role="alert">{t('budgetRange')}</p>}
        <BudgetAlert />
        <div className="grid gap-2 sm:grid-cols-2">
          <Period name={t('budgetToday')} row={data.today} />
          <Period name={t('budgetMonth')} row={data.month} />
        </div>
        <p className="text-xs text-muted-foreground">{t('budgetNote')}</p>
        <Button variant="outline" disabled={!valid} onClick={save}>{t('budgetSave')}</Button>
      </>}
      {(!data || error) && <p role="alert">{t('memoryFailed')}</p>}
    </DialogContent>
  </Dialog>;
}
