'use client';

import { useMemo, useState } from 'react';
import { BookOpen, Feather } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { appendReflection, journalReflection } from '@/lib/journal-guide';
import { Button } from './ui/button';

interface GuideProps {
  content: string;
  onChange: (text: string) => void;
  entryId: string | null;
}

const copy = {
  fr: {
    title: 'Pour aller plus loin', reply: 'Répondre', skip: 'Passer', finish: 'Terminer',
    answer: 'Ta réponse', add: 'Ajouter au journal', cancel: 'Annuler', reflect: 'Faire le point',
    resume: 'Continuer à écrire', excerpt: 'Un passage à retenir', emotions: 'Ressentis exprimés',
    discovery: 'Prise de conscience', next: 'Pour la suite', reopen: 'Revoir la question',
    empty: 'Aucun passage explicite repéré.', local: 'Réflexion sur cet appareil',
  },
  en: {
    title: 'A little further', reply: 'Answer', skip: 'Skip', finish: 'Finish',
    answer: 'Your answer', add: 'Add to journal', cancel: 'Cancel', reflect: 'Reflect',
    resume: 'Continue writing', excerpt: 'A passage to remember', emotions: 'Feelings expressed',
    discovery: 'What you noticed', next: 'Looking ahead', reopen: 'Show question',
    empty: 'No explicit statement found.', local: 'On-device reflection',
  },
};

type Labels = typeof copy.fr;

function Reflection({ labels, result }: { labels: Labels; result: ReturnType<typeof journalReflection> }) {
  const fields = [
    [labels.excerpt, result.excerpt], [labels.emotions, result.emotions],
    [labels.discovery, result.discovery], [labels.next, result.next],
  ];
  return (
    <dl className="mt-3 grid gap-3 sm:grid-cols-2">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0 rounded-xl bg-background/75 p-3">
          <dt className="mb-1 font-semibold">{label}</dt>
          <dd className="max-h-36 overflow-y-auto whitespace-pre-wrap">{value || labels.empty}</dd>
        </div>
      ))}
    </dl>
  );
}

function useGuideAnswer(content: string, prompt: string, onChange: GuideProps['onChange']) {
  const [mode, setMode] = useState<'ask' | 'answer' | 'skip' | 'reflect'>('ask');
  const [answer, setAnswer] = useState('');
  const [question, setQuestion] = useState('');
  const start = () => {
    setQuestion(prompt);
    setMode('answer');
  };
  const add = () => {
    if (!answer.trim()) return;
    onChange(appendReflection(content, question, answer));
    setAnswer('');
    setMode('skip');
  };
  return { mode, setMode, answer, setAnswer, question, start, add };
}

function ReviewButton({ reviewing, labels, onToggle }: { reviewing: boolean; labels: Labels; onToggle: () => void }) {
  return (
    <Button type="button" onClick={onToggle}
      className="ml-auto h-auto min-h-10 whitespace-normal rounded-xl bg-[#883d23] text-white hover:bg-[#72331e] dark:bg-[#f4af90] dark:text-[#351b13] dark:hover:bg-[#ffc3a7]">
      {reviewing ? labels.resume : labels.finish}
    </Button>
  );
}

const modeIcons = { reflect: BookOpen, ask: Feather, answer: Feather, skip: Feather };

function GuideSession({ content, onChange }: Omit<GuideProps, 'entryId'>) {
  const lang = useTranslation().language === 'fr' ? 'fr' : 'en';
  const labels = copy[lang];
  const result = useMemo(() => journalReflection(content, lang), [content, lang]);
  const { mode, setMode, answer, setAnswer, question, start, add } = useGuideAnswer(content, result.question, onChange);
  const reviewing = mode === 'reflect';
  const Icon = modeIcons[mode];
  return (
    <section aria-label={labels.local}
      className="mx-3 my-2 min-w-0 rounded-2xl border border-orange-900/20 bg-[#fff3ea] p-3 text-sm leading-relaxed text-[#49281d] [overflow-wrap:anywhere] dark:border-orange-200/20 dark:bg-[#38251e] dark:text-[#fff3ea] sm:mx-6 sm:p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        <Icon aria-hidden className="size-4 shrink-0 text-[#934223] dark:text-[#ffb28f]" />{reviewing ? labels.reflect : labels.title}
      </h3>
      {reviewing && <Reflection labels={labels} result={result} />}
      {mode === 'ask' && <p className="mt-1">{result.question}</p>}
      {mode === 'answer' && <>
        <p className="mt-1">{question}</p>
        <textarea aria-label={labels.answer} rows={2} value={answer} onChange={event => setAnswer(event.target.value)}
          className="mt-2 block w-full resize-y rounded-xl border bg-background p-3 text-base text-foreground focus-visible:ring-2 focus-visible:ring-ring" />
      </>}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {mode === 'ask' && <>
          <Button type="button" variant="ghost" onClick={start}>{labels.reply}</Button>
          <Button type="button" variant="ghost" onClick={() => setMode('skip')}>{labels.skip}</Button>
        </>}
        {mode === 'skip' && <Button type="button" variant="ghost" onClick={() => setMode('ask')}>{labels.reopen}</Button>}
        {mode === 'answer' ? <>
          <Button type="button" variant="outline" className="text-foreground" disabled={!answer.trim()} onClick={add}>
            {labels.add}
          </Button>
          <Button type="button" variant="ghost" onClick={() => { setAnswer(''); setMode('ask'); }}>{labels.cancel}</Button>
        </> : (
          <ReviewButton reviewing={reviewing} labels={labels} onToggle={() => setMode(reviewing ? 'ask' : 'reflect')} />
        )}
      </div>
    </section>
  );
}

export function JournalGuide({ content, onChange, entryId }: GuideProps): React.JSX.Element | null {
  if (!content.trim()) return null;
  return <GuideSession key={entryId} content={content} onChange={onChange} />;
}
