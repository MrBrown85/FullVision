// What a printed rubric or score sheet shows, for each student and blank.
import { outOfFor } from '../layer/grades/piece.ts';
import { pointsPercent } from '../layer/grades/scale.ts';
import { forStudents, percentText, pointsText } from '../layer/grades/words.ts';
import { courseDisplayName } from '../shared/data-courses-terms.ts';
import { formatDate, printedStudentName } from '../shared/data-utilities.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, RubricId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import type { Marked, Worked } from './sheetMarks.ts';
import { feedbackOf, handed, markedOn, statusOf, workedOut } from './sheetMarks.ts';
import type { Shown } from './sheetRubric.ts';
import { bareRow, ownRubric, rubricOn, shapeOf } from './sheetRubric.ts';
import { everyone } from './students.ts';
import type { SheetRow, SheetRubric } from './rubricShown.ts';

/** preferred: the Preferred Name. The last name always follows. */
export type NameOnSheet = 'preferred' | 'first';

/** The mark at the top right of a sheet, always as the class shows marks to a student. */
interface SheetMark {
  readonly text: string;
  /** What stands beside it. '' for nothing. */
  readonly word: string;
}

/** One student's sheet, or a blank one to write on. */
export interface Sheet {
  readonly key: string;
  /** '' on a blank one, which has a line for it. */
  readonly student: string;
  /** "Science 8 · Lab Report · Oct 10, 2026" */
  readonly about: string;
  /** Null for points, and Complete or Incomplete. */
  readonly rubric: SheetRubric | null;
  readonly rows: readonly SheetRow[];
  readonly mark: SheetMark | null;
  /** Missing, Excused or Late. '' for none. Late is not printed. */
  readonly status: string;
  readonly description: string;
  readonly feedback: string;
  readonly isScored: boolean;
}

/** As a student reads it, and never a number out of 4. A rubric with its own levels and one row puts its own first. */
function rubricMark(rubric: Shown, { rows, value }: Worked, { of, cell }: Marked): Sheet['mark'] {
  if (value === null || cell.kind !== 'level') return null;
  const words = forStudents.mark(of, value, cell.percent);
  const [only] = rows;
  const isOwn = rows.length === 1 && RubricScale.has(rubric) && only !== undefined && only.row.key > 0;
  return isOwn ? { text: only.row.given, word: words } : { text: words, word: '' };
}

function scoreMark({ piece, marked }: Marked): Sheet['mark'] {
  const { score } = marked;
  if (score === null) return null;
  if (piece.scoring === 'complete') return { text: score ? 'Complete' : 'Incomplete', word: '' };
  const outOf = outOfFor(piece, marked);
  if (outOf <= 0) return { text: pointsText(score), word: '' };
  return { text: `${pointsText(score)} / ${pointsText(outOf)}`, word: percentText(pointsPercent(score, outOf)) };
}

function dateOf(classId: ClassId, assessmentId: AssessmentId): string {
  const day = layer().work.read(classId, assessmentId)?.assigned;
  return day ? formatDate(day) : '';
}

/** "Science 8 · Lab Report · Oct 10, 2026" */
const aboutLine = (classId: ClassId, assessmentId: AssessmentId | null): string =>
  [
    courseDisplayName(layer().things.read(classId, 'class', classId)),
    assessmentId && layer().work.read(classId, assessmentId)?.title,
    assessmentId && dateOf(classId, assessmentId),
  ]
    .filter(Boolean)
    .join(' · ');

const descriptionOf = (classId: ClassId, assessmentId: AssessmentId): string =>
  (layer().work.read(classId, assessmentId)?.description ?? '').trim();

function sheetOf(cell: Cell, name: string): Sheet | null {
  const { classId, studentId, assessmentId } = cell;
  const marked = markedOn(cell);
  if (!marked) return null;
  const top = {
    key: studentId,
    student: name,
    about: aboutLine(classId, assessmentId),
    description: descriptionOf(classId, assessmentId),
  };
  const rubric = rubricOn(classId, assessmentId);
  if (!rubric) {
    const [mark, status, feedback] = [scoreMark(marked), statusOf(marked.marked), feedbackOf(handed(cell))];
    return { ...top, rubric: null, rows: [], mark, status, feedback, isScored: mark !== null };
  }
  const worked = workedOut(cell, rubric, marked);
  return {
    ...top,
    rubric: shapeOf(classId, rubric),
    rows: worked.rows.map(({ row }) => row),
    mark: rubricMark(rubric, worked, marked),
    status: worked.status,
    feedback: worked.feedback,
    isScored: worked.rows.some(({ level }) => level > 0),
  };
}

/** Each student's sheet, by last name. `name` is preferred or first. */
export const readSheets = kept(
  (
    classId: ClassId,
    assessmentId: AssessmentId,
    studentIds: readonly StudentId[],
    name: NameOnSheet,
  ): readonly Sheet[] => {
    const students = layer().students.list(classId);
    return everyone(classId).flatMap(({ id: studentId }) => {
      const student = studentIds.includes(studentId) && students.find(({ id }) => id === studentId);
      return (student && sheetOf({ classId, studentId, assessmentId }, printedStudentName(student, name))) || [];
    });
  },
);

function blankOf(classId: ClassId, rubric: Shown | null, assessmentId: AssessmentId | null): Sheet | null {
  if (!rubric) return null;
  return {
    key: 'blank',
    student: '',
    about: aboutLine(classId, assessmentId),
    rubric: shapeOf(classId, rubric),
    rows: rubric.rows.map(row => bareRow(classId, rubric, row, [])),
    mark: null,
    status: '',
    description: assessmentId ? descriptionOf(classId, assessmentId) : '',
    feedback: '',
    isScored: false,
  };
}

/** The work's rubric with a line for a name and nothing marked. */
export const readBlankSheet = kept((classId: ClassId, assessmentId: AssessmentId): Sheet | null =>
  blankOf(classId, rubricOn(classId, assessmentId), assessmentId),
);

/** The same for a rubric by itself. */
export const readBlankRubric = kept((classId: ClassId, rubricId: RubricId): Sheet | null =>
  blankOf(classId, ownRubric(classId, rubricId), null),
);
