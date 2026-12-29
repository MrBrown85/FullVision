// What each Core Competency means, fetched the first time one is asked about.
import type { Fields } from './check.ts';
import { fieldsOf, textOf } from './check.ts';
import { noteChoice } from './news.ts';

let coreWords: Fields = {};

/** '' until its words are here. */
export const coreWordsOf = (code: string): string => textOf(fieldsOf(coreWords[code])['description']);

/** A failed fetch is tried the next time. */
export async function loadCoreWords(): Promise<void> {
  if (Object.keys(coreWords).length) return;
  const file = await import('../shared/bank-core-competencies.js').catch(() => null);
  if (!file) return;
  coreWords = fieldsOf(file.BANK_CORE_COMPETENCIES);
  noteChoice();
}
