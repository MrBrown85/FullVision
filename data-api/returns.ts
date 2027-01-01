// Giving students their grades on a piece of work, and taking them back, in a class that holds grades until the teacher
// returns them.
import { markKey } from '../layer/change.ts';
import { dropChange, lastChange, remember } from './undo.ts';
import { may } from './access.ts';
import { readAssessment } from './assessments.ts';
import { kept, noteChoice } from './changes.ts';
import { gradedWith } from './groups.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { answersWaitFor, draftsSentence, firstNames, inWords } from './returnWords.ts';
import { markOn } from './separate.ts';
import { isDraft, isReturnable, isUnassessed, returning, revisionState, standOf } from './standing.ts';
import { everyone } from './students.ts';
import { draftsAmong, holdsGrades, shortDay, takesRevisions, takesWork, thoseAt } from './waiting.ts';

export { returnWords, someNames } from './returnWords.ts';

const STANDS = ['empty', 'draft', 'marks', 'returned', 'revising', 'revised'] as const;

/** Where one grade stands with the student, or the group it is given to. */
export interface ReturnState {
  /** empty: nothing graded. draft: it waits for a Return. marks: the grade is returned, and marks made on the work since
      are not. revising: sent back, and nothing in. revised: in again, and not
      graded yet. */
  readonly stands: (typeof STANDS)[number];
  /** "Nov 3", when it was last returned. '' when that isn't known, or never was. */
  readonly day: string;
  /** Under a draft, they still see the grade given before it. */
  readonly isGiven: boolean;
  /** A quiz's answer is still to assess, so Return asks first. */
  readonly isUnassessed: boolean;
  readonly canTakeBack: boolean;
}

/** Who in the class is where on this work. */
export interface ReturnLists {
  readonly toReturn: readonly StudentId[];
  readonly returned: readonly StudentId[];
  /** Work is in and not graded, and nothing is in. Empty while the piece takes none. */
  readonly toGrade: readonly StudentId[];
  readonly notIn: readonly StudentId[];
  readonly takesWork: boolean;
}

/** The grades a Return gives. */
export interface ToReturn {
  readonly students: readonly StudentId[];
  /** "3 drafts: Avery, Mia and Sam can’t see them yet." */
  readonly who: string;
  /** Whose grade stays back, because an answer is still to be assessed. '' for nobody. */
  readonly leftOut: string;
}

/** What waits to be returned on several pieces, over the whole class. */
export interface RunToReturn {
  readonly pieces: readonly { readonly assessmentId: AssessmentId; readonly count: number }[];
  readonly count: number;
  /** "4 drafts: Avery, Mia, Sam and 1 other can’t see them yet." Someone with two is named once. */
  readonly who: string;
  readonly leftOut: string;
}

/** Those a returned grade can be taken back from. */
export interface Returned {
  readonly students: readonly StudentId[];
  /** Their first names, in the order asked. */
  readonly names: readonly string[];
}

const hasMarksWaiting = ({ classId, studentId, assessmentId }: Cell): boolean =>
  layer().markups.isWaiting(classId, assessmentId, studentId);

const isGiven = (cell: Cell): boolean => markOn(cell).returned.given !== undefined;

type Stands = Pick<ReturnState, 'stands' | 'isGiven'> & { readonly at?: string | undefined };

/** Null: there is only a status, or the students see each save. */
function standsOf(cell: Cell, cells: readonly Cell[], isMarked: boolean): Stands | null {
  const { classId } = cell;
  const nothing = { stands: 'empty', isGiven: false } as const;
  if (!holdsGrades(classId)) return isMarked ? nothing : null;
  const drafts = cells.filter(isDraft);
  const given = drafts.find(isGiven);
  if (drafts.length)
    return { stands: 'draft', isGiven: Boolean(given), at: given && markOn(given).returned.returnedAt };
  if (standOf(cell) === 'returned') {
    const stands = cells.some(hasMarksWaiting) ? 'marks' : 'returned';
    return { stands, isGiven: false, at: markOn(cell).returned.returnedAt };
  }
  return markOn(cell).parts['status/'] && !isMarked ? null : nothing;
}

/** Null where there is nothing to return or say: the students see each save, there is only a status, or it is a reading
    benchmark. */
export const readReturnState = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): ReturnState | null => {
    const cell = { classId, studentId, assessmentId };
    const scoring = readAssessment(classId, assessmentId)?.scoring;
    if (!scoring || scoring === 'dibels') return null;
    const students = gradedWith(cell);
    // A group is given one grade, and each of them is asked again alone.
    const revision = students.length === 1 && takesRevisions(classId) ? revisionState(cell) : null;
    const isUnderWay = revision === 'open' || revision === 'sent';
    const stands: Stands | null = isUnderWay
      ? { stands: revision === 'open' ? 'revising' : 'revised', isGiven: false }
      : standsOf(
          cell,
          students.map(id => ({ ...cell, studentId: id })),
          revision === 'grading',
        );
    if (!stands) return null;
    return {
      stands: stands.stands,
      day: shortDay(classId, stands.at),
      isGiven: stands.isGiven,
      isUnassessed: students.some(id => isUnassessed(classId, assessmentId, id)),
      canTakeBack: !revision && readReturned(classId, assessmentId, students).students.length > 0,
    };
  },
);

/** Null where neither is asked: a class that holds no grades, on work nobody hands in, or a reading benchmark. */
export const readReturnLists = kept((classId: ClassId, assessmentId: AssessmentId): ReturnLists | null => {
  if (readAssessment(classId, assessmentId)?.scoring === 'dibels') return null;
  const takes = takesWork(classId, assessmentId);
  if (!holdsGrades(classId) && !takes) return null;
  const all = everyone(classId).map(({ id }) => id);
  return {
    toReturn: thoseAt(classId, assessmentId, all, 'toReturn'),
    returned: thoseAt(classId, assessmentId, all, 'returned'),
    toGrade: thoseAt(classId, assessmentId, all, 'toGrade'),
    notIn: thoseAt(classId, assessmentId, all, 'notIn'),
    takesWork: takes,
  };
});

/** These students, and those still graded in a group with them. */
const withGroups = (classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]) => [
  ...new Set([...students, ...students.flatMap(studentId => gradedWith({ classId, studentId, assessmentId }))]),
];

/** What Return would give, asked about these students: their drafts, and those of anyone graded in a group with them.
 * Null when there is nothing to return. */
export const readToReturn = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): ToReturn | null => {
    const drafts = draftsAmong(classId, assessmentId, studentIds);
    if (!drafts.length) return null;
    const students = draftsAmong(classId, assessmentId, withGroups(classId, assessmentId, drafts));
    const held = studentIds.filter(
      studentId => isUnassessed(classId, assessmentId, studentId) && isDraft({ classId, studentId, assessmentId }),
    );
    const names = firstNames(classId, held);
    const later = answersWaitFor(classId, assessmentId);
    return {
      students,
      who: draftsSentence(classId, students),
      leftOut: [
        names.length ? `Not returned: ${inWords(names)}, with an answer still to assess.` : '',
        later.length ? `Answers wait for ${inWords(firstNames(classId, later))}.` : '',
      ]
        .filter(Boolean)
        .join(' '),
    };
  },
);

const wholeClass = (classId: ClassId): readonly StudentId[] => everyone(classId).map(({ id }) => id);

export function readRunToReturn(classId: ClassId, assessmentIds: readonly AssessmentId[]): RunToReturn {
  const all = wholeClass(classId);
  const found = assessmentIds.flatMap(assessmentId => {
    const waiting = readToReturn(classId, assessmentId, all);
    return waiting ? [{ assessmentId, ...waiting }] : [];
  });
  const count = found.reduce((sum, { students }) => sum + students.length, 0);
  const students = [...new Set(found.flatMap(each => each.students))];
  return {
    pieces: found.map(({ assessmentId, students: those }) => ({ assessmentId, count: those.length })),
    count,
    who: draftsSentence(classId, students, count),
    leftOut: found.flatMap(({ leftOut }) => leftOut || []).join(' '),
  };
}

/** Returns every grade waiting on these pieces, the whole class's. */
export function returnRun(classId: ClassId, assessmentIds: readonly AssessmentId[]): void {
  for (const assessmentId of assessmentIds) returnGrades(classId, assessmentId, wholeClass(classId));
}

/** One of these on its way back stays returned: the Return is the newer choice. One waiting on another student goes
    on, now, since this Return is what Undo reaches next. */
function give(classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]): void {
  if (students.some(id => isTakingBack(classId, assessmentId, id))) keepReturned();
  else takeBackNow();
  returning().give(classId, assessmentId, students, 'unassessed too');
}

/** Returns the one grade that is open, with its group's, and the marks on its work, and answers whether any was waiting.
    Returned so, a quiz goes even with an answer still to assess: the teacher has been asked. */
export function returnGrade(cell: Cell): boolean {
  const { classId, studentId, assessmentId } = cell;
  const stands = readReturnState(classId, studentId, assessmentId)?.stands;
  if (!may(classId, 'edit') || (stands !== 'draft' && stands !== 'marks')) return false;
  const waiting = gradedWith(cell).filter(id => {
    const each = { ...cell, studentId: id };
    const state = revisionState(each);
    return state !== 'open' && state !== 'sent' && (isDraft(each) || hasMarksWaiting(each));
  });
  if (waiting.length) give(classId, assessmentId, waiting);
  return waiting.length > 0;
}

/** Returns the drafts these students hold on the work. They are counted again first, so an answer given late returns what is
 * waiting now. One on its way back stays returned. Answers whether there was any. */
export function returnGrades(classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): boolean {
  if (!may(classId, 'edit') || !holdsGrades(classId)) return false;
  const isWaiting = (studentId: StudentId) => isReturnable({ classId, studentId, assessmentId });
  const waiting = withGroups(classId, assessmentId, studentIds.filter(isWaiting)).filter(isWaiting);
  if (waiting.length) give(classId, assessmentId, waiting);
  return waiting.length > 0;
}

/** Whether the server has yet to answer for a Return of any of these. What was returned is on paper at once, and the server
    can still refuse it: what prints it waits for the answer, though the grade was marked again since. */
export const isReturnOnItsWay = (
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): boolean =>
  studentIds.some(student => {
    const waiting = layer().changes.waitingOn(classId, markKey({ student, work: assessmentId }));
    return waiting.filter(({ part }) => part === 'return').at(-1)?.put === true;
  });

/** Those who read as returned only by a Return on its way: a draft again, once it is answered, was refused. One marked again
    since is a draft already, and is asked about as one. */
export const readUnconfirmed = (
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
): readonly StudentId[] =>
  studentIds.filter(id => isReturnOnItsWay(classId, assessmentId, [id]) && !hasDraft(classId, assessmentId, [id]));

/** Whether any of these students' grades on the work is a draft now. */
export const hasDraft = (classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): boolean =>
  studentIds.some(studentId => isDraft({ classId, studentId, assessmentId }));

/** One already on its way back is left out. */
export const readReturned = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): Returned => {
    const isHeld = holdsGrades(classId) && readAssessment(classId, assessmentId)?.scoring !== 'dibels';
    const canTake = (studentId: StudentId): boolean =>
      isGiven({ classId, studentId, assessmentId }) && !isTakingBack(classId, assessmentId, studentId);
    const students = isHeld ? [...new Set(studentIds)].filter(canTake) : [];
    return { students, names: students.map(id => firstNames(classId, [id])[0] ?? 'a student') };
  },
);

/** Takes the grade back from each of these students who has it: they stop seeing it until it is returned again. */
export function takeBackGrades(classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]): void {
  const { students } = readReturned(classId, assessmentId, studentIds);
  if (may(classId, 'edit') && students.length) returning().takeBack(classId, assessmentId, students);
}

/** How long a grade on its way back can still be kept, in milliseconds. */
export const TO_UNDO = 6000;

let onItsWay: {
  readonly grade: string;
  readonly change: ChangeId | null;
  readonly send: () => void;
  readonly timer: ReturnType<typeof setTimeout>;
} | null = null;

const gradeOf = (...ids: readonly string[]): string => ids.join('|');

/** Whether this student's grade is on its way back, and can still be kept. */
export const isTakingBack = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): boolean =>
    onItsWay?.grade === gradeOf(classId, assessmentId, studentId),
);

/** Takes one student's grade back in six seconds, unless it is undone or `keepReturned` comes first. One
    already on its way goes now. */
export function takeBackSoon(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): void {
  takeBackNow();
  remember({
    classId,
    cell: { classId, studentId, assessmentId, rowId: null },
    stands: () => isTakingBack(classId, assessmentId, studentId),
    takeBack: () => {
      keepReturned();
      return () => {
        const isReturned = readReturned(classId, assessmentId, [studentId]).students.length > 0;
        if (isReturned) takeBackSoon(classId, assessmentId, studentId);
        return isReturned;
      };
    },
  });
  onItsWay = {
    grade: gradeOf(classId, assessmentId, studentId),
    change: lastChange(classId),
    send: () => takeBackGrades(classId, assessmentId, [studentId]),
    timer: setTimeout(takeBackNow, TO_UNDO),
  };
  noteChoice();
}

function stopWaiting(): (() => void) | null {
  if (!onItsWay) return null;
  const { send, timer, change } = onItsWay;
  clearTimeout(timer);
  onItsWay = null;
  if (change) dropChange(change); // kept or gone, there is no more to undo
  noteChoice();
  return send;
}

/** Leaves the grade on its way back as it was. */
export function keepReturned(): void {
  stopWaiting();
}

/** Takes back the grade on its way without waiting: the teacher is leaving. */
export function takeBackNow(): void {
  stopWaiting()?.();
}

// Before what waits is sent for the last time, which this must be part of.
window.addEventListener('pagehide', takeBackNow, { capture: true });
