'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { format } from 'date-fns';
import { Archive, Pencil, Plus, Sprout, Undo2 } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { changeIntentions, parseIntentions, weekCount, type Intention, type IntentionChange } from '@/lib/journal-intentions';
import { Button } from './ui/button';

const STORAGE_KEY = 'mivoa:local:intentions:v1';
const EVENT = 'mivoa:intentions-changed';
const primary = 'h-auto min-h-11 whitespace-normal bg-emerald-800 text-white hover:bg-emerald-900 dark:bg-emerald-200 dark:text-emerald-950 dark:hover:bg-emerald-100';
const secondary = 'h-auto min-h-11 whitespace-normal px-2';
type Week = { start: string; end: string };
type Editor = { label: string; id?: string };
type Apply = (action: IntentionChange) => void;

function snapshot(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '[]';
  } catch {
    return '';
  }
}

function subscribe(refresh: () => void): () => void {
  window.addEventListener('storage', refresh);
  window.addEventListener(EVENT, refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener(EVENT, refresh);
  };
}

function useLocalIntentions() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => '[]');
  const [failed, setFailed] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const apply = (action: IntentionChange) => {
    try {
      const current = parseIntentions(snapshot());
      if (!current) throw new Error('Unreadable intentions');
      localStorage.setItem(STORAGE_KEY, JSON.stringify(changeIntentions(current, action)));
      window.dispatchEvent(new Event(EVENT));
      setFailed(false);
      setEditor(null);
    } catch {
      setFailed(true);
    }
  };
  return { items: parseIntentions(raw), failed, apply, editor, setEditor };
}

function IntentionEditor({ editor, close, apply }: { editor: Editor; close: () => void; apply: Apply }) {
  const fr = useTranslation().language === 'fr';
  const [label, setLabel] = useState(editor.label);
  return (
    <form className="mt-3 space-y-2" onSubmit={event => {
      event.preventDefault();
      if (!label.trim()) return;
      apply({ type: editor.id ? 'edit' : 'create', id: editor.id ?? crypto.randomUUID(), label });
    }}>
      <label className="block text-sm font-medium">
        {fr ? 'Mon intention' : 'My intention'}
        <input autoFocus required maxLength={120} value={label} onChange={event => setLabel(event.target.value)}
          className="mt-1 block min-h-11 w-full rounded-lg border border-emerald-700 bg-background px-3 text-base text-foreground" />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button className={primary} type="submit" disabled={!label.trim()}>{fr ? 'Enregistrer' : 'Save'}</Button>
        <Button className={secondary} type="button" variant="ghost" onClick={close}>{fr ? 'Annuler' : 'Cancel'}</Button>
      </div>
    </form>
  );
}

type RowProps = Week & {
  item: Intention;
  today: string;
  apply: Apply;
  edit: () => void;
};

function IntentionRow({ item, today, start, end, apply, edit }: RowProps) {
  const fr = useTranslation().language === 'fr';
  const { id } = item;
  const count = weekCount(item, start, end);
  const unit = fr ? 'séance' : 'session';
  const undo = fr ? 'Annuler la dernière séance' : 'Undo last session';
  return (
    <div className="mt-3 min-w-0 space-y-2 border-t border-emerald-700/25 pt-3 dark:border-emerald-200/30">
      <p className="font-medium [overflow-wrap:anywhere]">{item.label}</p>
      <p className="text-sm" aria-live="polite">{count} {unit}{count === 1 ? '' : 's'} {fr ? 'cette semaine' : 'this week'}</p>
      {item.archived ? (
        <Button type="button" variant="ghost" className={secondary} onClick={() => apply({ type: 'resume', id })}>
          {fr ? 'Reprendre' : 'Resume'}
        </Button>
      ) : (
        <div className="flex flex-wrap items-center gap-1">
          {today >= start && today <= end && <Button className={primary} type="button"
            onClick={() => apply({ type: 'record', id, date: format(new Date(), 'yyyy-MM-dd') })}>
            <Plus />{fr ? 'Noter une séance' : 'Log a session'}
          </Button>}
          {count > 0 && <Button type="button" variant="ghost" className={secondary} aria-label={undo} title={undo}
            onClick={() => apply({ type: 'undo', id, start, end })}><Undo2 /></Button>}
          <Button type="button" variant="ghost" className={secondary} onClick={edit}><Pencil />{fr ? 'Modifier' : 'Edit'}</Button>
          <Button type="button" variant="ghost" className={secondary} onClick={() => apply({ type: 'archive', id })}>
            <Archive />{fr ? 'Archiver' : 'Archive'}
          </Button>
        </div>
      )}
    </div>
  );
}

export function JournalIntentions({ start, end, suggestion }: Week & { suggestion?: string }): React.JSX.Element {
  const fr = useTranslation().language === 'fr';
  const { items, failed, apply, editor, setEditor } = useLocalIntentions();
  const [today, setToday] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  useEffect(() => {
    const timer = window.setInterval(() => setToday(format(new Date(), 'yyyy-MM-dd')), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const archived = items?.filter(item => item.archived) ?? [];
  const row = (item: Intention) => <IntentionRow key={item.id} item={item} start={start} end={end}
    today={today} apply={apply} edit={() => setEditor({ id: item.id, label: item.label })} />;
  return (
    <section className="min-w-0 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-50">
      <h3 className="flex items-center gap-2 font-semibold"><Sprout aria-hidden size={21} />{fr ? 'Mes intentions' : 'My intentions'}</h3>
      {items && !editor && <Button type="button" className={`mt-3 ${primary}`}
        onClick={() => setEditor({ label: suggestion?.trim().slice(0, 120) ?? '' })}>
        <Plus />{fr ? 'Ajouter une intention' : 'Add an intention'}
      </Button>}
      {editor && <IntentionEditor key={editor.id ?? 'new'} editor={editor} close={() => setEditor(null)} apply={apply} />}
      {(!items || failed) && <p role="alert" className="mt-2 text-sm">{fr ? 'Stockage local indisponible. Aucune modification enregistrée.' : 'Local storage unavailable. Changes were not saved.'}</p>}
      {items?.filter(item => !item.archived).map(row)}
      {archived.length > 0 && <details className="mt-3">
        <summary className="cursor-pointer py-2 text-sm font-medium">{fr ? 'Intentions archivées' : 'Archived intentions'} ({archived.length})</summary>
        {archived.map(row)}
      </details>}
    </section>
  );
}
