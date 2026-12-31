/* The small words a comment is put together from: levels, numbers, lists, quotes. The grammar is the realiser's (shared/comment-realiser.ts). */
import { tenthsOf, wordOf } from '../../layer/grades/words.ts';
import { CommentRealiser as R } from '../comment-realiser.ts';

export const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/* "a", "a and b", "a, b and c" (no serial comma); a name given twice once. */
export const list = R.list;

/* A level as it prints (3.07 and 3.1 are the same figure), and the word
   it reads as. */
export const tenths = (v: unknown) => tenthsOf(Number(v));

export const word = (v: number) => wordOf(v);

/* Text that ends a sentence: its own . ! ? or … kept, else a period. */
export function _ended(text: string | null | undefined) {
  const t = String(text || '').trim();
  if (!t) return '';
  return /[.!?…]$/.test(t) ? t : t + '.';
}

export function _quote(text: string | null | undefined) {
  const t = _ended(text);
  return t ? '“' + t + '”' : '';
}

export function _answer(it: CbAnswer | null | undefined) {
  return it && it.v && it.v.text ? String(it.v.text).trim() : '';
}

/* A title as a comment quotes it: the lesson number ("4.3 ", "Lesson 2:")
   dropped. A title that is only a number keeps it. */
export const workTitle = R.workTitle;

export const numberWords = R.numberWords;

export const numberIn = R.numberIn;

export function _cap(w: string) {
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : '';
}

/* "a" or "an" by sound: a letter grade or initialism is said letter by
   letter ("an A", "a B", "an IE"); a word by its first sound ("an
   Extending", "a Proficient"). The realiser's rule (R.article). */
export const aOrAn = R.aOrAn;
