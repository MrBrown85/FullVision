// Marking a piece of work's blank cells Missing or Excused all at once, and taking that back.
import { may } from './access.ts';
import { readGivenTo } from './blocks.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { blanksMarked, blanksStand, markBlanks, unmarkBlanks } from '../shared/blank-cells.ts';
import { getSaveProblem } from '../shared/data-sync-status.ts';
import { forget, remember } from './undo.ts';

const keyOf = (classId: ClassId, assessmentId: AssessmentId) => `blanks ${classId} ${assessmentId}`;

/** What a blank cell can be marked. */
export type BlankStatus = 'missing' | 'excused';

/** Marks each of these students given the work, with no score, mark or status on it. Answers with how many. */
export function markBlankCells(
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
  status: BlankStatus,
): number {
  if (!may(classId, 'edit')) return 0;
  const given = readGivenTo(classId, assessmentId).filter(id => studentIds.includes(id));
  const marks = markBlanks(classId, assessmentId, given, status === 'missing' ? 'NS' : 'EXC');
  if (!marks.length || getSaveProblem()) return 0;
  remember({
    classId,
    cell: null,
    key: keyOf(classId, assessmentId),
    stands: () => may(classId, 'edit') && blanksStand(classId, assessmentId, marks),
    takeBack: () => {
      unmarkBlanks(classId, assessmentId, marks);
      const marked = studentIds.filter(id => marks.some(({ sid }) => sid === id));
      return () => markBlankCells(classId, assessmentId, marked, status) > 0;
    },
  });
  return marks.length;
}

/** Whether any marked this way, on this device, are still to be taken back. */
export const hasMarkedBlanks = kept((classId: ClassId, assessmentId: AssessmentId): boolean =>
  Boolean(blanksMarked(classId, assessmentId).length),
);

/** Takes off every mark given this way, except where the cell has changed since. */
export function unmarkBlankCells(classId: ClassId, assessmentId: AssessmentId): void {
  if (!may(classId, 'edit')) return;
  unmarkBlanks(classId, assessmentId, blanksMarked(classId, assessmentId));
  forget(keyOf(classId, assessmentId));
}
