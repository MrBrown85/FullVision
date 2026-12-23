// The toolbar's Show: what is waiting for the teacher, one kind at a time.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Count, Waiting } from '../../../data-api/waiting.ts';

export type Show = 'all' | keyof Waiting;

export interface ShowChoice {
  readonly id: Show;
  readonly name: string;
  /** How many wait. Null on All. */
  readonly count: number | null;
  readonly tip: string;
}

const KINDS = [
  {
    id: 'toGrade',
    name: 'To Grade',
    on: 'Showing only the work waiting to grade. Click to show everything.',
    off: 'Show only the students and assessments with work waiting to grade.',
  },
  {
    id: 'toReturn',
    name: 'To Return',
    on: 'Showing only the drafts to return. Click to show everything.',
    off: 'Show only the students and assessments with a draft to return.',
  },
  {
    id: 'questions',
    name: 'Questions',
    on: 'Showing only the work with a question waiting. Click to show everything.',
    off: 'Show only the students and assessments with a question waiting for you.',
  },
] as const;

const countOf = (waiting: Waiting, show: Show): Count | null => {
  const count = show === 'all' ? null : waiting[show];
  return count?.total ? count : null;
};

/** A choice with nothing left waiting goes back to All. */
export const showNow = (waiting: Waiting, chosen: Show): Show => (countOf(waiting, chosen) ? chosen : 'all');

/** A second press on a choice lets it go. */
export const nextShow = (now: Show, pressed: Show): Show => (now === pressed ? 'all' : pressed);

/** The kinds one student has waiting. */
export const kindsWaiting = (waiting: Waiting, studentId: StudentId): readonly Show[] =>
  KINDS.map(({ id }) => id).filter(id => waiting[id]?.students.includes(studentId));

/** All, and each kind with something waiting. None when nothing is. */
export function showChoices(waiting: Waiting, now: Show): readonly ShowChoice[] {
  const kinds = KINDS.flatMap(({ id, name, on, off }) => {
    const count = countOf(waiting, id);
    return count ? [{ id, name, count: count.total, tip: now === id ? on : off }] : [];
  });
  return kinds.length ? [{ id: 'all', name: 'All', count: null, tip: '' }, ...kinds] : [];
}

/** The rows and columns `show` leaves. */
export function onlyWaiting(
  waiting: Waiting,
  show: Show,
  students: readonly Student[],
  assessments: readonly Assessment[],
): { readonly students: readonly Student[]; readonly assessments: readonly Assessment[] } {
  const count = countOf(waiting, show);
  if (!count) return { students, assessments };
  return {
    students: students.filter(({ id }) => count.students.includes(id)),
    assessments: assessments.filter(({ id }) => count.assessments.includes(id)),
  };
}
