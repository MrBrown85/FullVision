// The mark by the student's name once their rubric has been printed (docs/plans/grader-parity.md, U2).
import type { Cell } from '../../../data-api/marks.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import { readPrintMark } from '../../../data-api/rubricPrints.ts';
import { LABELS } from './labels.ts';

export const PRINT_DOOR = { readPrintMark };

export interface GraderPrinted {
  /** "Printed Oct 30", or "Changed Since Printed". */
  readonly words: string;
  /** The sheet would show something else now. */
  readonly isChanged: boolean;
}

/** Null where nothing was printed, and for a group: each of its students has their own. */
export function printedOf(
  { classId, studentId, assessmentId }: Cell,
  unit: Pick<GradeUnit, 'group'>,
  door: typeof PRINT_DOOR = PRINT_DOOR,
): GraderPrinted | null {
  const mark = unit.group ? null : door.readPrintMark(classId, assessmentId, studentId);
  if (mark?.stands === 'printed') return { words: `Printed ${mark.day}`, isChanged: false };
  return mark?.stands === 'changed' ? { words: LABELS.changedSince, isChanged: true } : null;
}
