// The student's own answers in the comment: exactly as they were written, in one of two set sentences, and only when the
// teacher presses Quote This.
import type { Pronouns } from '../../../data-api/commentEngine.ts';
import type { Answer } from '../../../data-api/commentVoice.ts';
import type { Row } from './rows.ts';
import { isTyped, quoteRow } from './rows.ts';

type Frames = readonly [string, string];
/** {N} the name, {s} she, {O} her, {P} her (whose), {V} a verb's s, {IS} is or are, {Q} the answer. */
const FRAMES: Readonly<Record<string, Frames>> = {
  better: [
    'Asked what {s} want{V} to get better at, {N} wrote: {Q}',
    '{N} named what {s} want{V} to get better at: {Q}',
  ],
  hard: ['Asked what is hard for {O} right now, {N} wrote: {Q}', '{N} named what is hard for {O} right now: {Q}'],
  good: [
    'Asked what {s} {IS} good at as a learner, {N} wrote: {Q}',
    '{N} named what {s} {IS} good at as a learner: {Q}',
  ],
  goal: ['{N}’s goal, in {P} own words: {Q}', '{N} set this goal: {Q}'],
};

/** What may be quoted of an answer: its first paragraph, on one line. '' when none of it may. */
export function quotable({ key, text, isPrivate }: Answer): string {
  if (isPrivate || !(key in FRAMES)) return '';
  return (text.split(/\n\s*\n/)[0] ?? '').replace(/\s+/g, ' ').trim();
}

/** `name`: the one the teacher calls the student by. */
export interface Quoted {
  readonly name: string;
  readonly pronouns: Pronouns;
}

function sentence(quoted: Quoted, key: string, words: string, frame: 0 | 1): string {
  const { subj, obj, poss } = quoted.pronouns;
  const isThey = subj === 'they';
  const says: Readonly<Record<string, string>> = {
    N: quoted.name,
    s: subj,
    O: obj,
    P: poss,
    V: isThey ? '' : 's',
    IS: isThey ? 'are' : 'is',
    Q: `“${words}”${/[.!?…]$/.test(words) ? '' : '.'}`,
  };
  return (FRAMES[key]?.[frame] ?? '').replace(/\{(\w+)\}/g, (_, slot: string) => says[slot] ?? '');
}

/** The answer in each of its two sentences. None when it may not be quoted. */
export function quotesOf(quoted: Quoted, answer: Answer): readonly Row[] {
  const words = quotable(answer);
  if (!words) return [];
  return ([0, 1] as const).map(frame => quoteRow(answer.key, frame, sentence(quoted, answer.key, words, frame)));
}

/** How many sentences an answer may run to and still be found again. */
const LONGEST = 6;

/** Sentences read back from a saved comment that are one of the student's answers, as that answer again. */
export function withQuotes(rows: readonly Row[], quoted: Quoted, answers: readonly Answer[]): readonly Row[] {
  const known = answers.flatMap(answer => quotesOf(quoted, answer));
  if (!known.length) return rows;
  const next: Row[] = [];
  for (let i = 0; i < rows.length;) {
    const from = i;
    const ends = Array.from({ length: LONGEST }, (_, n) => from + n + 1).filter(end => end <= rows.length);
    const found = ends
      .map(end => rows.slice(from, end))
      .filter(run => run.every(row => !row.words && !row.isClassLine && (!row.isEdited || isTyped(row))))
      .flatMap(run => {
        const text = run.map(row => row.text).join(' ');
        const quote = known.find(row => row.text === text);
        return quote ? [{ quote, length: run.length }] : [];
      })[0];
    const own = rows[from];
    if (found) next.push(found.quote);
    else if (own) next.push(own);
    i += found?.length ?? 1;
  }
  return next;
}
