// The Assignments page's Show: All, Submitted, To Grade, To Return and Not In. Each lists only the work it counts, and in
// each card only the students it counts. The rules and the words are today's (teacher/assign-show.ts).
import type { Assignment } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { ShowLists } from '../../../data-api/showLists.ts';
import type { WorkShow, WorkAsked } from './asked.ts';

export type Lists = Readonly<Record<AssessmentId, ShowLists>>;

interface WorkShowChoice {
  readonly id: WorkShow;
  readonly name: string;
  /** What it does, or how to let it go. '' for All. */
  readonly tip: string;
  /** Null for no number. */
  readonly count: number | null;
}

/** What Show offers, and what is on. Null where there is nothing but All. */
export interface WorkShowBar {
  readonly chosen: WorkShow;
  readonly choices: readonly WorkShowChoice[];
}

const TIPS = {
  submitted: 'Show only the assessments with work sent in, and only the students who sent it.',
  toGrade: 'Show only the work waiting to be graded, and only the students it is from.',
  toReturn: 'Show only the assessments with a draft to return.',
  notIn: 'Show only the students who have not sent work yet. Excused students are left out.',
} as const;
const NAMES = { submitted: 'Submitted', toGrade: 'To Grade', toReturn: 'To Return', notIn: 'Not In' } as const;

const NOBODY: readonly StudentId[] = [];
const listOf = (lists: Lists, id: AssessmentId, show: WorkShow): readonly StudentId[] =>
  show === 'all' ? NOBODY : (lists[id]?.[show] ?? NOBODY);

/** What is really on: To Return lets go by itself once the last draft is returned, and a choice the class has lost goes. */
export function showNow(work: readonly Assignment[], lists: Lists, asked: WorkAsked, takesWork: boolean): WorkShow {
  if (asked.show === 'toReturn') return work.some(({ id }) => lists[id]?.toReturn.length) ? 'toReturn' : 'all';
  return takesWork ? asked.show : 'all';
}

export function barOf(
  work: readonly Assignment[],
  lists: Lists,
  chosen: WorkShow,
  takesWork: boolean,
): WorkShowBar | null {
  const total = (count: (own: ShowLists) => number) =>
    work.reduce((sum, { id }) => sum + (lists[id] ? count(lists[id]) : 0), 0);
  const toReturn = total(own => own.toReturn.length);
  const choice = (id: Exclude<WorkShow, 'all'>, count: number | null = null): WorkShowChoice => ({
    id,
    name: NAMES[id],
    tip: id === chosen ? 'Click again to show everything.' : TIPS[id],
    count,
  });
  const choices = [
    ...(takesWork
      ? [
          choice('submitted'),
          choice(
            'toGrade',
            total(own => own.toGradeCount),
          ),
        ]
      : []),
    ...(toReturn ? [choice('toReturn', toReturn)] : []),
    ...(takesWork ? [choice('notIn')] : []),
  ];
  return choices.length ? { chosen, choices: [{ id: 'all', name: 'All', tip: '', count: null }, ...choices] } : null;
}

/** Whether a choice keeps this assessment on the page. */
export const isListed = (id: AssessmentId, lists: Lists, show: WorkShow, asked: WorkAsked): boolean =>
  show === 'all' || listOf(lists, id, show).length > 0 || (show !== 'toReturn' && asked.listed[id] !== undefined);

/** The students an open card is for. Null for all of them. To Return keeps the whole card. */
export function studentsShown(
  id: AssessmentId,
  lists: Lists,
  show: WorkShow,
  asked: WorkAsked,
): readonly StudentId[] | null {
  if (show === 'all' || show === 'toReturn') return null;
  return [...new Set([...(asked.listed[id] ?? []), ...listOf(lists, id, show)])];
}

/** Holds on to what a choice has listed, so work graded meanwhile stays. The same object when there is no more of it. */
export function keepListed(work: readonly Assignment[], lists: Lists, asked: WorkAsked): WorkAsked {
  const { show, listed } = asked;
  if (show === 'all' || show === 'toReturn') return asked;
  const more = work.flatMap(({ id }) => {
    const [had, now] = [listed[id], listOf(lists, id, show)];
    if (!now.length || (had && now.every(student => had.includes(student)))) return [];
    return [[id, [...new Set([...(had ?? []), ...now])]] as const];
  });
  return more.length ? { ...asked, listed: { ...listed, ...Object.fromEntries(more) } } : asked;
}
