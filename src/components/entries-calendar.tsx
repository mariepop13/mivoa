'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { enUS, fr } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { cn } from '@/lib/utils';

interface EntriesCalendarProps {
  day: string | null;
  counts: Map<string, number>;
  onDay: (day: string | null) => void;
}

const iso = (date: Date) => format(date, 'yyyy-MM-dd');
const control = 'inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground';

function move(date: Date, key: string, french: boolean): Date | undefined {
  const locale = french ? fr : enUS;
  switch (key) {
    case 'ArrowLeft': return addDays(date, -1);
    case 'ArrowRight': return addDays(date, 1);
    case 'ArrowUp': return addDays(date, -7);
    case 'ArrowDown': return addDays(date, 7);
    case 'Home': return startOfWeek(date, { locale });
    case 'End': return endOfWeek(date, { locale });
    case 'PageUp': return addMonths(date, -1);
    case 'PageDown': return addMonths(date, 1);
    default: return undefined;
  }
}

function dayLabel(date: Date, count: number, french: boolean): string {
  const label = french ? format(date, 'd MMMM yyyy', { locale: fr }) : format(date, 'MMMM d, yyyy', { locale: enUS });
  const names = french ? ['entrée', 'entrées'] : ['entry', 'entries'];
  const noun = names[Number(french ? count > 1 : count !== 1)];
  return `${label}, ${count} ${noun}`;
}

function useCalendar({ day, onDay }: EntriesCalendarProps) {
  const french = useTranslation().language === 'fr';
  const locale = french ? fr : enUS;
  const today = iso(new Date());
  // Browsing another month never changes the filter until a date is selected.
  const [view, setView] = useState({ selection: day, cursor: day ?? today });
  const cursor = view.selection === day ? view.cursor : day ?? today;
  const date = parseISO(cursor);
  const start = startOfMonth(date);
  const week = startOfWeek(start, { locale });
  const days = eachDayOfInterval({ start, end: endOfMonth(start) });
  const focus = useRef(false);
  const active = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (focus.current) active.current?.focus();
    focus.current = false;
  }, [cursor]);

  function keyDown(event: KeyboardEvent<HTMLButtonElement>, current: Date) {
    const next = move(current, event.key, french);
    if (!next) return;
    event.preventDefault();
    if (iso(next) === cursor) return;
    focus.current = true;
    setView({ selection: day, cursor: iso(next) });
  }

  function select(value: string | null) {
    setView({ selection: value, cursor: value ?? today });
    onDay(value);
  }

  return { french, locale, week, start, days, today, day, active, cursor, keyDown, select, date, setView };
}

function dayStyle(today: boolean, count: number, selected: boolean) {
  return cn(control, 'min-w-0 flex-col gap-0.5 leading-none focus-visible:z-10',
    today && 'ring-1 ring-inset ring-foreground',
    count > 0 && 'bg-primary/15 font-semibold',
    selected && 'bg-foreground font-semibold text-background hover:bg-foreground');
}

function badgeStyle(selected: boolean) {
  return cn('min-w-4 rounded-full px-1 text-[10px] leading-[14px]',
    selected ? 'bg-background text-foreground' : 'bg-foreground text-background');
}

function MonthGrid({ calendar, counts }: { calendar: ReturnType<typeof useCalendar>; counts: Map<string, number> }) {
  const { french, locale, week, start, days, today, day, active, cursor, keyDown, select } = calendar;
  return (
    <div className="grid grid-cols-7 gap-0.5 text-center text-sm tabular-nums">
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i} aria-hidden className="py-1.5 text-xs font-medium text-muted-foreground">
          {format(addDays(week, i), 'EEEEEE', { locale })}
        </span>
      ))}
      {days.map((current, index) => {
        const value = iso(current);
        const count = counts.get(value) ?? 0;
        const selected = day === value;
        return (
          <button type="button" key={value} ref={cursor === value ? active : null}
            tabIndex={cursor === value ? 0 : -1} aria-label={dayLabel(current, count, french)}
            aria-current={value === today ? 'date' : undefined} aria-pressed={selected}
            style={index === 0 ? { gridColumnStart: (start.getDay() - week.getDay() + 7) % 7 + 1 } : undefined}
            onKeyDown={event => keyDown(event, current)} onClick={() => select(selected ? null : value)}
            className={dayStyle(value === today, count, selected)}>
            {current.getDate()}
            {count > 0 && (
              <span className={badgeStyle(selected)}>
                {count > 99 ? '99+' : count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function EntriesCalendar(props: EntriesCalendarProps): React.JSX.Element {
  const calendar = useCalendar(props);
  const { day, french, locale, today, select, date, setView } = calendar;
  return (
    <section aria-label={french ? 'Calendrier des entrées' : 'Entries calendar'}
      className="min-w-0 rounded-2xl border bg-card p-2 text-card-foreground shadow-sm sm:p-3">
      <div className="flex items-center justify-between gap-1">
        <button type="button" className={control} aria-label={french ? 'Mois précédent' : 'Previous month'}
          onClick={() => setView({ selection: day, cursor: iso(addMonths(date, -1)) })}>
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <h3 aria-live="polite" className="text-center font-headline text-base font-semibold first-letter:uppercase">
          {format(date, 'MMMM yyyy', { locale })}
        </h3>
        <button type="button" className={control} aria-label={french ? 'Mois suivant' : 'Next month'}
          onClick={() => setView({ selection: day, cursor: iso(addMonths(date, 1)) })}>
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
      <MonthGrid calendar={calendar} counts={props.counts} />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t pt-1 text-xs font-medium">
        <button type="button" className={cn(control, 'px-2')} onClick={() => select(today)}>
          {french ? 'Aujourd\u2019hui' : 'Today'}
        </button>
        <button type="button" className={cn(control, 'px-2')} aria-pressed={!day} onClick={() => select(null)}>
          {french ? 'Toutes les dates' : 'All dates'}
        </button>
      </div>
    </section>
  );
}
