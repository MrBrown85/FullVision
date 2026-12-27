// A class's grades, worked out by layer/grades and kept until something changes. Every grade in door/ is read from here.
import { UNLINKED_TAG_ID } from '../shared/constants.ts';
import '../data-api/layer.ts';
import { gradesOf } from '../layer/grades/for-class.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import type { Basis } from '../layer/grades/overall.ts';
import { dataVersion } from './changes.ts';
import { readTerms, readTermShown } from './classes.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { toRowId } from './ids.ts';
import { layer } from './parts.ts';

let at = -1;
let had = new Map<string, Grades | null>();

/** Its grades as they are for the term on screen, or as a report on the day `until` has them. `which`: returned is only what
    students have been given. Null: it isn't here. */
export function classGrades(
  classId: ClassId,
  until = endShown(classId),
  which: 'all' | 'returned' = 'all',
): Grades | null {
  if (at !== dataVersion()) {
    had = new Map();
    at = dataVersion();
  }
  const key = `${classId} ${until} ${which}`;
  const grades = had.get(key) ?? gradesOf(layer(), classId, { which, until });
  had.set(key, grades);
  return grades;
}

/** The last day of the term on screen. Null for the whole year. */
function endShown(classId: ClassId): string | null {
  const shown = readTermShown(classId);
  return readTerms(classId).find(({ number }) => number === shown)?.ends || null;
}

/** What the grades say of one piece of work, or `none` when it isn't in the class or is a Draft. */
export function onPiece<T>(
  classId: ClassId,
  assessmentId: AssessmentId,
  none: T,
  read: (grades: Grades, piece: Piece) => T,
): T {
  const grades = classGrades(classId);
  const piece = grades?.of.work.find(({ id }) => id === assessmentId);
  return grades && piece && !piece.isDraft ? read(grades, piece) : none;
}

/** What the report of the term on screen prints for a student's letter. */
export function basisOf(classId: ClassId, studentId: StudentId): Basis {
  const report = readTermShown(classId);
  return report === null ? 'grade' : layer().reports.read(classId, { student: studentId, report }).basis;
}

/** The one row of work that is on no competency: a level for the whole of it. */
export const WHOLE: RowId = toRowId(UNLINKED_TAG_ID);
/** What a row's marks are kept under. */
export const keyOf = (rowId: RowId): string => (rowId === WHOLE ? '' : rowId);
