import { englishRecall } from './en';
import { frenchRecall } from './fr';
import type { RecallProfile } from './types';

export function recallProfile(language: string): RecallProfile | undefined {
  if (language === 'en') return englishRecall;
  if (language === 'fr') return frenchRecall;
  return undefined;
}
