import { z } from 'zod';

const key = 'mivoa:local:vector-usage:v1';
const limitKey = 'mivoa:local:memory-limit:v1';
const event = 'mivoa:budget:change';
export const defaultLimit = 100;
export const maximumLimit = 1000;
const limitSchema = z.number().int().min(1).max(maximumLimit);
const count = z.number().int().nonnegative();
const totals = z.object({ spent: count, usd: z.number().finite().nonnegative(), unknown: count });
const stats = totals.extend({ day: z.string(), calls: count, days: z.record(z.string(), totals).optional() });
type Total = z.infer<typeof totals>;
const zero = (): Total => ({ spent: 0, usd: 0, unknown: 0 });

export function dayId(now = new Date()): string {
  // Preserve the zero-based month used by earlier installations.
  return [now.getFullYear(), now.getMonth(), now.getDate()].join('-');
}

function ledger(day: string) {
  const raw = localStorage.getItem(key);
  const saved = raw ? stats.parse(JSON.parse(raw)) : { ...zero(), calls: 0, day, days: {} };
  const days: Record<string, Total> = saved.days ?? {
    [saved.day]: { spent: saved.spent, usd: 0, unknown: saved.spent },
  };
  return { ...saved, days };
}

function dailyLimit(): number {
  const raw = localStorage.getItem(limitKey);
  return raw === null ? defaultLimit : limitSchema.parse(Number(raw));
}

export function setLimit(value: number): void {
  localStorage.setItem(limitKey, String(limitSchema.parse(value)));
  window.dispatchEvent(new Event(event));
  window.dispatchEvent(new Event('mivoa:concepts:change'));
}

export function estimate(limit: number): number {
  return limit * 30 * 1000 * 0.02 / 1_000_000;
}

export function usage() {
  const day = dayId();
  const state = ledger(day);
  const today = state.days[day] ?? zero();
  const month = zero();
  const prefix = day.slice(0, day.lastIndexOf('-') + 1);
  for (const [date, row] of Object.entries(state.days)) {
    if (!date.startsWith(prefix)) continue;
    month.spent += row.spent;
    month.usd += row.usd;
    month.unknown += row.unknown;
  }
  return { today, month, spent: today.spent, limit: dailyLimit(), usd: state.usd, unknown: state.unknown };
}

export function watchBudget(update: () => void) {
  const timer = setInterval(update, 30000);
  window.addEventListener(event, update);
  window.addEventListener('storage', update);
  window.addEventListener('focus', update);
  return () => {
    clearInterval(timer);
    window.removeEventListener(event, update);
    window.removeEventListener('storage', update);
    window.removeEventListener('focus', update);
  };
}

function persist(state: ReturnType<typeof ledger>): void {
  const day = dayId();
  localStorage.setItem(key, JSON.stringify({ ...state, day, spent: state.days[day]?.spent ?? 0 }));
  window.dispatchEvent(new Event(event));
}

export async function reserve(authorized: () => boolean): Promise<string | null> {
  if (!navigator.locks) return null;
  return navigator.locks.request('mivoa:daily-budget', () => {
    const day = dayId();
    const state = ledger(day);
    const row = state.days[day] ??= zero();
    if (row.spent >= dailyLimit() || !authorized()) return null;
    row.spent++;
    row.unknown++;
    persist(state);
    return day;
  });
}

export async function recordCost(day: string, cost: unknown): Promise<void> {
  await navigator.locks.request('mivoa:daily-budget', () => {
    const state = ledger(day);
    const row = state.days[day];
    if (!row) return;
    state.calls++;
    if (typeof cost === 'number' && Number.isFinite(cost) && cost >= 0) {
      row.usd += cost;
      state.usd += cost;
      row.unknown = Math.max(0, row.unknown - 1);
    } else state.unknown++;
    persist(state);
  });
}
