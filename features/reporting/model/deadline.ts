// An IE's deadline: the days it may be, and the sentence that says it.
import { readToday } from '../../../data-api/classObservations.ts';
import { commentBank, engine } from '../../../data-api/commentEngine.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { readSavedComment, saveCommentChange } from '../../../data-api/commentSaved.ts';
import type { Desk } from './desk.ts';
import { classmatesOf, commit, lastSentences, readDesk, usesOf } from './desk.ts';
import { insertAt } from './parts.ts';
import type { Row } from './rows.ts';
import { asWritten, bankRow, compose, isTheirs, sameWords } from './rows.ts';
import { leastUsed } from './say.ts';

/** The first and last days a deadline may be, YYYY-MM-DD: from today to the end of the school year. */
export function deadlineDays(classId: ClassId): { readonly first: string; readonly last: string } {
  const { min, max } = engine().deadlineRange(classId, readToday(classId));
  return { first: min ?? '', last: max ?? '' };
}

/** The one picked. '' for none, or for one that has passed or is after the school year. */
export const deadlineOf = ({ facts: { grade } }: Pick<Desk, 'facts'>): string =>
  grade.ieDeadlineOk ? grade.ieDeadline : '';
/** One was picked, and it can't stand any more. */
export const isDeadlinePast = ({ facts: { grade } }: Pick<Desk, 'facts'>): boolean =>
  grade.ieDeadline !== '' && !grade.ieDeadlineOk;

/** "January 26" */
export const dayNamed = (day: string): string => engine().deadlineText(day);

interface MonthDay {
  readonly day: string;
  readonly number: number;
  readonly isOff: boolean;
}

/** Each day of a month, the empty places before its first, and whether each may be picked. */
export interface Month {
  /** "2027-01" */
  readonly id: string;
  readonly name: string;
  readonly blanks: number;
  readonly days: readonly MonthDay[];
  /** '' when no day there may be picked. */
  readonly before: string;
  readonly after: string;
}

const monthOf = (year: number, month: number): string => {
  const at = new Date(Date.UTC(year, month, 1));
  return at.toISOString().slice(0, 7);
};

export function monthShown(classId: ClassId, id: string): Month {
  const { first, last } = deadlineDays(classId);
  const [year = 0, month = 1] = id.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const [before, after] = [monthOf(year, month - 2), monthOf(year, month)];
  return {
    id,
    name: start.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    blanks: start.getUTCDay(),
    days: Array.from({ length: count }, (_, i) => {
      const day = `${id}-${String(i + 1).padStart(2, '0')}`;
      return { day, number: i + 1, isOff: day < first || day > last };
    }),
    before: before >= first.slice(0, 7) ? before : '',
    after: after <= last.slice(0, 7) ? after : '',
  };
}

/** After the plan, else before what follows it, else last. */
function deadlinePlace(rows: readonly Row[]): number {
  const plan = rows.map(({ step }) => step).lastIndexOf('iePlan');
  if (plan >= 0) return plan + 1;
  const next = rows.findIndex(({ step }) => ['support', 'ieMeeting', 'closer'].includes(step ?? ''));
  return next < 0 ? rows.length : next;
}

/** The sentence Generate would use for the deadline now picked. */
function deadlineSentence(desk: Desk): Row | null {
  const { context, place } = desk;
  const last = lastSentences(place);
  const step = commentBank().DRAFT_STEPS.find(({ key }) => key === 'ieDeadline');
  const fits = step ? commentBank().stepPool(step, context) : [];
  const fresh = fits.filter(({ id }) => !last.includes(id));
  const [first] = leastUsed(classmatesOf(place).length ? usesOf(desk) : {}, fresh.length ? fresh : fits);
  return first ? bankRow(first, context, 'ieDeadline') : null;
}

/** "December 1" is not in "December 18". */
const holdsDay = (text: string, day: string): boolean => day !== '' && new RegExp(`${day}(?!\\d)`).test(text);

/** The rows once another day is picked: only the day changes in the sentence that says it, and the first day picked puts
    that sentence in. */
function withDay(desk: Desk, was: string): readonly Row[] {
  const now = dayNamed(deadlineOf(desk));
  const { rows, path } = desk;
  const says = (row: Row) => row.step === 'ieDeadline' && !isTheirs(row) && holdsDay(row.text, was);
  const said = rows.find(says) ?? rows.find(({ text }) => holdsDay(text, was) && /\bIE\b/.test(text));
  if (said) {
    const text = said.text.replace(was, now);
    const next = isTheirs(said) || said.isEarlier ? { ...said, text } : asWritten(said, text);
    return rows.map(row => (row === said ? next : row));
  }
  if (path !== 'ie' || !rows.length || rows.some(({ step }) => step === 'ieDeadline')) return rows;
  const fresh = deadlineSentence(desk);
  return fresh ? insertAt(rows, deadlinePlace(rows), fresh) : rows;
}

/** Saves the day with what the student is reported on, and puts it in the comment. */
export function pickDeadline({ place }: Desk, day: string): void {
  const { first, last } = deadlineDays(place.classId);
  if (day < first || day > last) return;
  const { basis, deadline } = readSavedComment(place);
  saveCommentChange(place, { basis, deadline: day });
  const desk = readDesk(place);
  if (!desk) return;
  const rows = withDay(desk, dayNamed(deadline));
  if (!sameWords(compose(rows).text, desk.saved.words)) commit(desk, rows);
}
