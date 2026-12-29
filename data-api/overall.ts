// The Gradebook's Overall column and its Class Average row. shared/calc.ts works out every figure, over the whole class and
// in its grading style; a search or a filter on the page never changes them.
import { readAssessment } from './assessments.ts';
import { kept, keptForStudent } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import './layer.ts';
import {
  classColumnAverage,
  classColumnAverageText,
  classGradeSummary,
  classPointsAverageText,
  getOverallProficiency,
  levelWord,
  pointsToProf,
  roundLevel,
  studentGradeBadges,
  studentOverallSortValue,
  viewedReportTerm,
} from '../shared/calc.ts';
import { getGradingScale } from '../shared/data-courses-terms.ts';
import { pieceOf } from './piece.ts';
import { everyone } from './students.ts';

/** A student's Overall: a line for each grade the class shows. None when they have no grade yet. */
export interface Overall {
  readonly grades: readonly Shown[];
  /** "Proficient", under the number in a Proficiency class. '' in the others. */
  readonly word: string;
  /** What the column sorts by: the percent in a Letter class, else the level. Null when they have no grade yet. */
  readonly sortsBy: number | null;
}

function gradeOf(badge: unknown): readonly Shown[] {
  const { text, level } = fieldsOf(badge);
  return badge ? [{ text: textOf(text), level: numberOf(level) ?? 0 }] : [];
}

export const readOverall = keptForStudent((classId: ClassId, studentId: StudentId): Overall => {
  const { prof, letter } = fieldsOf(studentGradeBadges(classId, studentId, viewedReportTerm(classId)));
  return {
    grades: [...gradeOf(prof), ...gradeOf(letter)],
    word: prof && !letter ? textOf(levelWord(classId, getOverallProficiency(classId, studentId))) : '',
    sortsBy: numberOf(studentOverallSortValue(classId, studentId)),
  };
});

/** The average of every student's Overall. '' when nobody has one. */
export const readClassOverall = kept((classId: ClassId): Shown => {
  const students = everyone(classId).map(({ id }) => id);
  const { text, level } = fieldsOf(classGradeSummary(classId, students));
  return { text: textOf(text), level: numberOf(level) ?? 0 };
});

/** The class's own scale: the percent each level starts at. The usual one when it has none. */
function scaleOf(classId: ClassId): Parameters<typeof pointsToProf>[2] {
  const boundaries = listOf(fieldsOf(getGradingScale(classId))['boundaries']).map(row => {
    const { min, proficiency } = fieldsOf(row);
    return { min: numberOf(min) ?? 0, proficiency: numberOf(proficiency) ?? 0 };
  });
  return boundaries.length ? { boundaries } : {};
}

/** The Class Average on one row of an assessment: a competency, or a rubric's criterion. '' when nobody counts. */
export const readRowAverage = kept((classId: ClassId, assessmentId: AssessmentId, rowId: RowId): Shown => {
  const piece = pieceOf(classId, assessmentId) ?? {};
  const average: unknown = classColumnAverage(classId, everyone(classId), {
    assessment: handBack(piece),
    tagIds: [rowId],
  });
  if (!average) return { text: '', level: 0 };
  return {
    text: textOf(classColumnAverageText(classId, handBack(piece), handBack(average))),
    level: roundLevel(numberOf(fieldsOf(average)['avg'])),
  };
});

/** The Class Average of one assessment: "3.1", "6/10", or "85%" for Complete/Incomplete work. '' when nobody counts. */
export const readClassAverage = kept((classId: ClassId, assessmentId: AssessmentId): Shown => {
  const scoring = readAssessment(classId, assessmentId)?.scoring;
  const piece = pieceOf(classId, assessmentId) ?? {};
  const average: unknown = scoring
    ? classColumnAverage(classId, everyone(classId), { assessment: handBack(piece) })
    : null;
  if (!average) return { text: '', level: 0 };
  const words = scoring === 'points' ? classPointsAverageText(handBack(piece), handBack(average)) : null;
  const { avg, pct } = fieldsOf(average);
  const percent = numberOf(pct);
  return {
    text: textOf(words ?? classColumnAverageText(classId, handBack(piece), handBack(average))),
    level: percent === null ? roundLevel(numberOf(avg)) : pointsToProf(percent, 100, scaleOf(classId)),
  };
});
