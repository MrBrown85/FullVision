// An assessment's dates and its Late Work, which go to the server together, in the order it takes them
// (shared/data-assessment-dates.ts): read, moved, and put back exactly.
import { may } from './access.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import { assignedOn, dueOn, piecesFor } from './gradeQuestions.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import './layer.ts';
import { moveAssessmentDates } from '../shared/data-assessment-dates.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { getAssessmentStudentWork } from '../shared/data-student-work.ts';
import { noteChoice } from './changes.ts';
import { remember } from './undo.ts';

/** What students may send after the due date. keep: yes, marked late. term: until the end of the term that holds the due
 * date. until: until a day. stop: no. */
export type LateWork = 'keep' | 'term' | 'until' | 'stop';
const LATE = ['keep', 'term', 'until', 'stop'] as const;

/** Days as YYYY-MM-DD, '' for none. */
export interface WorkDates {
  readonly assigned: string;
  readonly due: string;
  readonly late: LateWork;
  /** The last day, for `until`. */
  readonly until: string;
}

/** As stored: the class's Until day stays even where it no longer means anything. */
export function storedDates(classId: ClassId, id: AssessmentId): WorkDates | null {
  const [piece] = piecesFor(classId, [id]);
  if (!piece) return null;
  const work = fieldsOf(getAssessmentStudentWork(classId, id, true));
  const late = oneOf(work['after_due'], LATE) ?? 'keep';
  return {
    assigned: assignedOn(piece),
    due: dueOn(piece),
    late,
    until: late === 'until' ? textOf(work['accept_until']).slice(0, 10) : '',
  };
}

/** `day` moved by a number of days. */
export function dayMoved(day: string, by: number): string {
  const moved = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(moved.getTime())) return day;
  moved.setUTCDate(moved.getUTCDate() + by);
  return moved.toISOString().slice(0, 10);
}

/** A last day before the due date is none: the server makes it Yes, Marked Late. */
export const settled = (to: WorkDates): WorkDates =>
  to.late === 'until' && to.until && to.due && to.until < to.due ? { ...to, late: 'keep', until: '' } : to;

const isSame = (a: WorkDates | null, b: WorkDates): boolean =>
  a !== null && a.assigned === b.assigned && a.due === b.due && a.late === b.late && a.until === b.until;

/** Only what changes is sent. */
function send(classId: ClassId, id: AssessmentId, to: WorkDates): Promise<unknown> {
  const now = storedDates(classId, id);
  if (!now || isSame(now, to)) return Promise.resolve();
  return moveAssessmentDates(classId, id, {
    ...(to.assigned !== now.assigned && { dateAssigned: to.assigned }),
    ...(to.due !== now.due && { dueDate: to.due || null }),
    ...((to.late !== now.late || to.until !== now.until) && {
      afterDue: to.late,
      acceptUntil: to.late === 'until' ? to.until : null,
    }),
  });
}

/** Where each piece goes. */
export type DatesTo = Readonly<Record<AssessmentId, WorkDates>>;

const idsIn = (classId: ClassId, to: DatesTo): readonly AssessmentId[] =>
  listOf(getAssessments(classId))
    .map(row => textOf(fieldsOf(row)['id']))
    .flatMap(id => Object.keys(to).filter((key): key is AssessmentId => key === id));

/** Moves them, and answers with the change that puts each back. One changed since, here or elsewhere, is left alone. */
export function moveDates(classId: ClassId, to: DatesTo): ChangeId | null {
  if (!may(classId, 'edit')) return null;
  const moved = idsIn(classId, to).flatMap(id => {
    const [was, next] = [storedDates(classId, id), to[id]];
    return was && next && !isSame(was, settled(next)) ? [{ id, was, now: settled(next) }] : [];
  });
  if (!moved.length) return null;
  const sendAll = (pick: 'was' | 'now') => {
    // Signed in, Late Work can follow its dates a step later, which nothing else tells.
    Promise.all(moved.map(each => send(classId, each.id, each[pick]))).then(noteChoice, noteChoice);
  };
  sendAll('now');
  const standing = () => moved.filter(({ id, now }) => isSame(storedDates(classId, id), now));
  return remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => may(classId, 'edit') && standing().length > 0,
    takeBack: () => {
      Promise.all(standing().map(({ id, was }) => send(classId, id, was))).then(noteChoice, noteChoice);
      return () => moveDates(classId, to) !== null;
    },
  });
}
