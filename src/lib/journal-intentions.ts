import { isMatch } from 'date-fns';

export interface Intention {
  id: string;
  label: string;
  sessions: string[];
  archived: boolean;
}

export type IntentionChange =
  | { type: 'create' | 'edit'; id: string; label: string }
  | { type: 'archive' | 'resume'; id: string }
  | { type: 'record'; id: string; date: string }
  | { type: 'undo'; id: string; start: string; end: string };

const validDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && isMatch(value, 'yyyy-MM-dd');

function validIntention(item: Intention): boolean {
  return Boolean(item && typeof item.id === 'string' && item.id.length
    && typeof item.label === 'string' && item.label.trim() && item.label.length <= 120
    && typeof item.archived === 'boolean' && Array.isArray(item.sessions) && item.sessions.every(validDate));
}

export function parseIntentions(raw: string): Intention[] | null {
  try {
    const items: unknown = JSON.parse(raw);
    if (!Array.isArray(items) || !items.every(validIntention)) return null;
    return new Set(items.map(item => item.id)).size === items.length ? items : null;
  } catch {
    return null;
  }
}

export function weekCount(item: Intention, start: string, end: string): number {
  return item.sessions.filter(day => day >= start && day <= end).length;
}

function updateIntention(item: Intention, change: IntentionChange): Intention {
  if (change.type === 'archive' || change.type === 'resume') {
    return { ...item, archived: change.type === 'archive' };
  }
  if (item.archived) return item;
  if (change.type === 'edit') return { ...item, label: change.label.trim() };
  if (change.type === 'record') {
    return { ...item, sessions: [...item.sessions, change.date] };
  }
  if (change.type === 'undo') {
    const sessions = [...item.sessions];
    for (let index = sessions.length - 1; index >= 0; index--) {
      if (sessions[index] >= change.start && sessions[index] <= change.end) {
        sessions.splice(index, 1);
        break;
      }
    }
    return { ...item, sessions };
  }
  return item;
}

export function changeIntentions(items: Intention[], change: IntentionChange): Intention[] {
  const exists = items.some(item => item.id === change.id);
  if (exists === (change.type === 'create')) throw new Error('Intention changed');
  const next = change.type === 'create'
    ? [...items, { id: change.id, label: change.label.trim(), sessions: [], archived: false }]
    : items.map(item => item.id === change.id ? updateIntention(item, change) : item);
  if (!next.every(validIntention)) throw new Error('Invalid intention');
  return next;
}
