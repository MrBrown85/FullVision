// The letters on a chip: two or three for each column, and never the same for two in a class.
import type { ClassColumn } from '../../../data-api/classColumns.ts';

/** Left out of a name's initials. */
const JOINING = new Set(['and', 'or', 'of', 'on', 'the', 'a', 'an', 'to', 'in', 'for', 'with', 'by', 'at']);

const wordsIn = (name: string): readonly string[] => name.split(/[^A-Za-z0-9]+/).filter(Boolean);
const initialsOf = (words: readonly string[], most: number): string =>
  (words.length === 1
    ? (words[0] ?? '').slice(0, most)
    : words
        .slice(0, most)
        .map(word => word.charAt(0))
        .join('')
  ) //
    .toUpperCase();

/** What all of them start with. */
const sharedStart = (codes: readonly string[]): string =>
  codes.reduce((start, code) => {
    const differs = start.split('').findIndex((letter, i) => code[i] !== letter);
    return differs < 0 ? start : start.slice(0, differs);
  });

/** From the Ministry's codes where every competency has one: QP1 and QP2 are QP. Else the name's: Continuity & Change is
 * CC. */
function firstTry({ folderId, codes, title, name }: ClassColumn): string {
  const start = codes.length && codes.every(Boolean) ? sharedStart(codes) : '';
  const letters = (folderId ? start.replace(/[^A-Za-z].*$/, '') : start).replace(/[^A-Za-z]/g, '');
  return letters.slice(0, 3).toUpperCase() || initialsOf(wordsIn(title || name), 2);
}

const isTaken = (codes: readonly string[], code: string): boolean => codes.filter(each => each === code).length > 1;

/** Two columns that would share one take their names' initials, and then a number: the code's own, or their place. */
export function codesOf(columns: readonly ClassColumn[]): readonly string[] {
  const first = columns.map(firstTry);
  const second = first.map((code, i) => {
    const column = columns[i];
    const words = wordsIn(column?.name || column?.title || '').filter(word => !JOINING.has(word.toLowerCase()));
    return isTaken(first, code) ? initialsOf(words, 3) || code : code;
  });
  return second.map((code, i) => {
    const own = /(\d+)(?!.*\d)/.exec(columns[i]?.codes[0] ?? '')?.[1];
    return isTaken(second, code) ? code + (own ?? String(i + 1)) : code;
  });
}
