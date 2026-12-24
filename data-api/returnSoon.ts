// A Return pressed on one student's or group's own block: it goes six seconds later, unless it is undone first
// (teacher/assign-block-return.ts). Another one, or `returnNow`, sends it at once. Closing the page sends nothing, and the
// grade stays a draft.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { readToReturn, returnGrades } from './returns.ts';
import { dropChange, remember } from './undo.ts';

/** How long it can still be undone, in milliseconds. */
export const RETURN_WAITS = 6000;

let waiting: {
  readonly key: string;
  readonly change: ChangeId;
  readonly send: () => void;
  readonly timer: ReturnType<typeof setTimeout>;
} | null = null;

const keyOf = (...ids: readonly string[]): string => ids.join('|');

/** Whether this block's Return is on its way, and can still be undone. */
export const isReturning = kept(
  (classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): boolean =>
    waiting?.key === keyOf(classId, assessmentId, studentId),
);

function stop(): (() => void) | null {
  if (!waiting) return null;
  const { timer, change, send } = waiting;
  clearTimeout(timer);
  waiting = null;
  dropChange(change);
  noteChoice();
  return send;
}

/** Sends the one on its way without waiting. */
export function returnNow(): void {
  stop()?.();
}

/** `studentId` names the block, and `students` are those its grade goes to. Null when none of them has a draft. */
export function returnSoon(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentId: StudentId,
  students: readonly StudentId[],
): ChangeId | null {
  const key = keyOf(classId, assessmentId, studentId);
  if (!may(classId, 'edit') || waiting?.key === key || !readToReturn(classId, assessmentId, students)) return null;
  returnNow();
  const change = remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => waiting?.key === key,
    takeBack: () => {
      stop();
      return () => returnSoon(classId, assessmentId, studentId, students) !== null;
    },
  });
  // Counted again as it goes: only what still waits is given.
  const send = () => void returnGrades(classId, assessmentId, students);
  waiting = { key, change, send, timer: setTimeout(returnNow, RETURN_WAITS) };
  noteChoice();
  return change;
}
