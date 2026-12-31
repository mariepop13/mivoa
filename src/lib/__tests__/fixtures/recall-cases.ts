import type { Entry } from '../../../repositories/types';

export interface RecallCase {
  id: string;
  entries: Entry[];
  query: string;
  expected: string[];
}

export function note(id: string, content: string, date = '2025-05-16'): Entry {
  return {id, date, content, createdAt: date, updatedAt: date};
}
