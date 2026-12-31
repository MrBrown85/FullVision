// The Gradebook's Overall column and its Class Average row, over the whole class and in its grading style. A search or a
// filter on the page never changes them.
import type { ColumnAverage } from '../layer/grades/column.ts';
import { averageText, columnAverage } from '../layer/grades/column.ts';
import { classShown, overallParts, overallValue } from '../layer/grades/overall.ts';
import type { Scale } from '../layer/grades/scale.ts';
import { levelOfPoints, levelRead } from '../layer/grades/scale.ts';
import { classWord } from '../layer/grades/words.ts';
import { kept, keptForStudent } from './changes.ts';
import { basisOf, classGrades, keyOf, onPiece } from './classGrades.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { everyone } from './students.ts';

/** A student's Overall: a line for each grade the class shows. None when they have no grade yet. */
export interface Overall {
  readonly grades: readonly Shown[];
  /** "Proficient", under the number in a Proficiency class. '' in the others. */
  readonly word: string;
  /** What the column sorts by: the percent in a Letter class, else the level. Null when they have no grade yet. */
  readonly sortsBy: number | null;
}

const NOBODY: Shown = { text: '', level: 0 };

export const idsIn = (classId: ClassId): readonly StudentId[] => everyone(classId).map(({ id }) => id);

export const readOverall = keptForStudent((classId: ClassId, studentId: StudentId): Overall => {
  const grades = classGrades(classId);
  if (!grades) return { grades: [], word: '', sortsBy: null };
  const { level, letter } = overallParts(grades, studentId, basisOf(classId, studentId));
  return {
    grades: [level, letter].filter(each => each !== null),
    word: level && !letter ? classWord(grades.of, grades.overall(studentId)) : '',
    sortsBy: overallValue(grades, studentId),
  };
});

/** The average of every student's Overall. '' when nobody has one. */
export const readClassOverall = kept((classId: ClassId): Shown => {
  const grades = classGrades(classId);
  return grades ? classShown(grades, idsIn(classId)) : NOBODY;
});

/** The level an average's colour is. */
export const levelOf = ({ isPoints, percent, value }: ColumnAverage, scale: Scale): number =>
  isPoints ? levelOfPoints(percent, 100, scale) : levelRead(value);

/** The Class Average on one row of an assessment: a competency, or a rubric's criterion. '' when nobody counts. */
export const readRowAverage = kept((classId: ClassId, assessmentId: AssessmentId, rowId: RowId): Shown =>
  onPiece(classId, assessmentId, NOBODY, (grades, piece) => {
    const average = columnAverage(grades, idsIn(classId), { piece, row: keyOf(rowId) });
    return average ? { text: averageText(grades.of, average), level: levelRead(average.value) } : NOBODY;
  }),
);

/** The Class Average of one assessment: "3.1", "6/10", or "85%" for Complete/Incomplete work. '' when nobody counts. */
export const readClassAverage = kept((classId: ClassId, assessmentId: AssessmentId): Shown =>
  onPiece(classId, assessmentId, NOBODY, (grades, piece) => {
    const average = columnAverage(grades, idsIn(classId), { piece });
    if (!average) return NOBODY;
    return { text: averageText(grades.of, average, 'points'), level: levelOf(average, grades.of.scale) };
  }),
);
