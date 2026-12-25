// The Grades tab, with what is in the row that is open, in one answer.
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { GradesGrouping, GradesTab } from '../model/grades.ts';
import { readGradesTab } from '../model/grades.ts';
import type { PieceFilter } from '../model/pieces.ts';
import type { InsidePiece } from './overviewTab.ts';
import { insideOf } from './overviewTab.ts';

interface GradesOpen {
  readonly tab: GradesTab;
  /** Null with no row open. */
  readonly inside: InsidePiece | null;
}

/** `isWhole`: the class is known to be whole. */
export function readGradesOpen(
  classId: ClassId,
  studentId: StudentId,
  by: GradesGrouping,
  filter: PieceFilter,
  withClass: boolean,
  open: AssessmentId | null,
  isWhole: boolean,
): GradesOpen {
  return {
    tab: readGradesTab(classId, studentId, by, filter, withClass ? 'class' : '', isWhole ? 'whole' : ''),
    inside: open && insideOf(classId, studentId, open),
  };
}
