'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { ArrowUpRight, BookOpen, ChevronLeft, ChevronRight, GitBranch, ShieldCheck } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { useAllEntries } from '@/repositories/storage-provider';
import type { Entry } from '@/repositories/types';
import { readMemorySettings, watchMemory } from '@/lib/local-memory';
import { eligible, observeIndex, readIndex } from '@/lib/memory-index';
import { buildThreads } from '@/lib/journal-threads';
import { intentionFrom, weeklyReview, weekRange } from '@/lib/weekly-review';
import { JournalIntentions } from './journal-intentions';

const card = 'min-w-0 space-y-3 rounded-2xl border bg-card p-4 sm:p-5';
const heading = 'font-serif text-xl font-medium tracking-tight';
const accent = 'text-orange-900 dark:text-orange-200';
const snapshot = () => JSON.stringify(readMemorySettings());
const indexSnapshot = () => localStorage.getItem('mivoa:local:concepts:v1') ?? '';
const empty = () => '';
export type GrowthView = 'threads' | 'week';

interface Props {
  view: GrowthView;
  selectedId: string | null;
  open: (entry: Entry) => void;
  ask: (question: string) => void;
}

function Sources({ notes, open }: { notes: Entry[]; open: Props['open'] }) {
  const fr = useTranslation().language === 'fr';
  return <ol className="divide-y">
    {notes.map(note => <li key={note.id}>
      <button className="flex w-full gap-3 py-3 text-left hover:underline" onClick={() => open(note)}>
        <BookOpen className={'mt-1 size-4 shrink-0 ' + accent} />
        <span className="min-w-0">
          <span className={'block text-xs font-medium ' + accent}>
            {note.date} · {note.title || (fr ? 'Ouvrir la note' : 'Open note')}
          </span>
          <span className="line-clamp-3">{note.content}</span>
        </span>
      </button>
    </li>)}
  </ol>;
}

function Thread({ notes, open, fr }: { notes: Entry[]; open: Props['open']; fr: boolean }) {
  const [all, setAll] = useState(false);
  const title = notes[0].title || notes[0].content.slice(0, 58);
  const visible = notes.length > 3 && !all ? [notes[0], notes[1], notes[notes.length - 1]] : notes;
  return <article className={card}>
    <div className={'flex items-center gap-2 text-xs font-semibold ' + accent}>
      <GitBranch className="size-4" />{notes.length} {fr ? 'notes liées' : 'related entries'}
    </div>
    <h2 className={heading}>{title}</h2>
    <p className="text-sm text-muted-foreground">
      {fr ? 'Du premier passage au plus récent' : 'From the first passage to the latest'}
    </p>
    <Sources notes={visible} open={open} />
    {visible.length < notes.length && <button className="min-h-10 underline" onClick={() => setAll(true)}>
      {fr ? 'Voir tout le fil' : 'Show entire thread'}</button>}
    <details className="text-sm text-muted-foreground">
      <summary className="cursor-pointer py-2">{fr ? 'Pourquoi ce lien ?' : 'Why this connection?'}</summary>
      {fr ? 'Mivoa compare les mots, les liens enregistrés et les vecteurs disponibles sur cet appareil. Vérifie les passages en ouvrant les notes.'
        : 'Mivoa compares words, saved links and available vectors on this device. Open the notes to check the passages.'}
    </details>
  </article>;
}

function WeekArt() {
  return <svg aria-hidden="true" className="h-28 w-full rounded-xl" viewBox="0 0 360 112" preserveAspectRatio="xMidYMid slice">
    <defs>
    <linearGradient id="sky" x2="0" y2="1">
    <stop stopColor="#ebc0a3"/>
    <stop offset="1" stopColor="#ffe9ba"/>
    </linearGradient>
    </defs>
    <rect width="360" height="112" fill="url(#sky)"/>
    <circle fill="#fff3c7" cx="104" cy="55" r="30"/>
    <path fill="#acb6a3" d="M0 38Q33 40 54 58T154 67L218 56L360 63V112H0Z"/>
    <path fill="#6b9590" d="M0 69H360V112H0Z"/>
    <path stroke="#f3dfb4" strokeLinecap="round" strokeWidth="2" d="M66 75h55m-33 5h53m-62 6h32m-10 5h27m-57 6h49m-33 8h20"/>
    <path fill="#335951" d="M116 112L198 88L216 77L272 73L327 49L360 47V112Z"/>
    <path fill="#fff5df" d="M234 77L240 30H253L259 77Z"/>
    <path fill="#b55a3d" d="M238 42H255L256 54H237Z M237 23L247 15L257 23Z"/>
    <path fill="#273f3c" d="M237 31H257V34H237Z M241 24H253V31H241Z M244 67H250V77H244Z"/>
    <path fill="#fff2be" d="M244 25H250V30H244Z"/>
    <path fill="none" stroke="#5a5445" strokeWidth="1.6" d="M147 23q6 0 9 5q3-6 11-6m9 14q4 0 6 3q3-5 8-4"/>
    </svg>;
}

function Review({ review, open, fr }: {
  review: ReturnType<typeof weeklyReview>; open: Props['open']; fr: boolean;
}) {
  const { notes, days, recurring, emotions, insight } = review;
  return <article className={card}>
    <WeekArt />
    <h2 className={heading}>{fr ? 'Au fil de la semaine' : 'Through the week'}</h2>
    <p>{fr ? 'Notes' : 'Entries'} · {notes.length} · {fr ? 'Jours d\u2019écriture' : 'Writing days'} · {days}</p>
    {recurring && <p>{fr ? 'Un thème qui revient' : 'A recurring topic'} · <strong>{recurring[0]}</strong>
      {' · '}{recurring[1].size} {fr ? 'jours' : 'days'}</p>}
    {emotions.length > 0 && <div className="space-y-2">
      <h3 className="font-medium">{fr ? 'Ressentis exprimés' : 'In your words'}</h3>
      {[...new Set([emotions[0], emotions[emotions.length - 1]])].map(r =>
        <button key={r.entry.id} className="block border-l-2 border-primary pl-3 text-left hover:underline" onClick={() => open(r.entry)}>
          <span className="block text-xs text-muted-foreground">{r.entry.date}</span>{r.emotions}
        </button>)}
    </div>}
    {insight && <button className="text-left hover:underline" onClick={() => open(insight.entry)}>
      <strong className="block">{fr ? 'Une découverte' : 'A discovery'}</strong>{insight.discovery}</button>}
    {notes.length > 0 && <details><summary className="cursor-pointer py-2">{fr ? 'Vérifier les sources' : 'Check sources'} ({notes.length})</summary>
      <Sources notes={notes} open={open} /></details>}
  </article>;
}

export function JournalGrowth({ view, selectedId, open, ask }: Props) {
  const fr = useTranslation().language === 'fr';
  const { data } = useAllEntries();
  const [offset, setOffset] = useState(0);
  const settings = useSyncExternalStore(watchMemory, snapshot, empty);
  const index = useSyncExternalStore(observeIndex, indexSnapshot, empty);
  const range = weekRange(new Date(), offset, fr);
  const notes = useMemo(() => {
    const blocked = new Set<string>(settings ? JSON.parse(settings).excluded : []);
    return (data ?? []).filter(note => eligible(note, blocked));
  }, [data, settings]);
  const isWeek = view === 'week';
  const review = weeklyReview(notes, range, fr);
  const groups = useMemo(() => {
    const records = index ? readIndex().records : [];
    const pool = isWeek ? notes.filter(note => note.date >= range.start && note.date <= range.end) : notes;
    return buildThreads(pool, records).sort((a, b) =>
      Number(b.some(e => e.id === selectedId)) - Number(a.some(e => e.id === selectedId)));
  }, [notes, index, isWeek, range.start, range.end, selectedId]);
  const topic = review.recurring?.[0];
  const questions = [
    topic ? (fr ? 'Quels progrès ai-je faits autour de « ' + topic + ' » ?' : 'What progress have I made with ' + topic + '?')
      : (fr ? 'Quels progrès ai-je faits dans mes projets personnels ?' : 'How have my projects progressed?'),
    fr ? 'Qu\u2019est-ce qui m\u2019a aidée à avancer ?' : 'What has helped me move forward?',
  ];
  return <section className="mx-auto max-w-5xl space-y-4 px-4 py-5 text-sm leading-relaxed text-foreground [overflow-wrap:anywhere] sm:p-6">
    <p className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4" />
      {fr ? 'Sur cet appareil · Hors brouillons et exclusions' : 'On this device · Drafts and exclusions skipped'}</p>
    <h1 className="font-serif text-3xl tracking-tight">{isWeek ? (fr ? 'Ma semaine' : 'My week') : (fr ? 'Mes fils' : 'My threads')}</h1>
    {isWeek && <div className="flex items-center justify-between rounded-xl border bg-card">
      <button className="p-3" aria-label={fr ? 'Semaine précédente' : 'Previous week'} onClick={() => setOffset(offset - 1)}><ChevronLeft /></button>
      <span className="text-center font-medium">{range.title}</span>
      <button className="p-3 disabled:opacity-40" disabled={!offset} aria-label={fr ? 'Semaine suivante' : 'Next week'} onClick={() => setOffset(offset + 1)}><ChevronRight /></button>
    </div>}
    <div className="grid items-start gap-4 md:grid-cols-2">
      <div className="min-w-0 space-y-4">
        {isWeek && <Review review={review} open={open} fr={fr} />}
        {!groups.length && <p className={card}>{fr ? 'Pas encore de fil ici. Quand plusieurs notes se rejoignent, elles apparaissent ensemble.' : 'No thread yet. Related entries will appear together here.'}</p>}
        {groups.map(group => <Thread key={group[0].id} notes={group} open={open} fr={fr} />)}
      </div>
      <div className="min-w-0 space-y-4">
        <JournalIntentions start={range.start} end={range.end} suggestion={intentionFrom(isWeek ? review.notes : groups[0] ?? [])} />
        <article className={card}>
          <h2 className={heading}>{fr ? 'Explorer mon journal' : 'Explore my journal'}</h2>
          {questions.map(question => <button className={'flex w-full items-center justify-between gap-2 border-t py-3 text-left ' + accent}
            key={question} onClick={() => ask(question)}>{question}<ArrowUpRight className="size-4 shrink-0" /></button>)}
          <p className="text-xs text-muted-foreground">{fr ? 'La question s\u2019ouvre dans le chat. Tu décides de l\u2019envoyer à OpenRouter.' : 'Review the question in chat before sending to OpenRouter.'}</p>
        </article>
      </div>
    </div>
  </section>;
}
