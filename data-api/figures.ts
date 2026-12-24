// A class's grades as its spreadsheet takes them (the Gradebook's Export): figures, where the page has marks and colours.
// Every one is shared/calc.ts's, and says what today's file says.
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { readCompetencies } from './competencies.ts';
import { readGrade } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import {
  assessmentCellValue,
  classColumnAverage,
  courseGradeMode,
  formatColumnAverageLevel,
  formatCoursePercent,
  formatLevel,
  formatLevelAs,
  getCourseLetterData,
  getGroupProficiency,
  getOverallProficiency,
  getSectionProficiency,
  levelToPercent,
  oneDecimal,
  wholePercent,
} from '../shared/calc.ts';
import { formatPoints, isCompletionScored, isPointsScored } from '../shared/constants.ts';
import { getSections } from '../shared/data-learning-map.ts';
import { COURSES } from '../shared/data.ts';
import { pieceOf } from './piece.ts';
import { everyone, readStudents } from './students.ts';

type ByAssessment = Readonly<Record<AssessmentId, string>>;

/** One student's figures, '' for each they don't have. */
interface StudentFigures {
  /** On the school's list, not the one they go by. */
  readonly name: string;
  /** In the order of the class's folders. */
  readonly folders: readonly string[];
  /** In the order of the class's competencies. */
  readonly competencies: readonly string[];
  readonly overall: string;
  readonly finalPercent: string;
  /** "B (78%)". */
  readonly letter: string;
  readonly scores: ByAssessment;
}

export interface ClassFigures {
  /** The class's own name, without its block. */
  readonly className: string;
  readonly showsLetter: boolean;
  /** Only folders with something in them. */
  readonly folders: readonly string[];
  /** In the learning map's order. */
  readonly competencies: readonly string[];
  /** By last name. */
  readonly students: readonly StudentFigures[];
  readonly averages: ByAssessment;
}

/** A score in full: "Complete", where the page has a tick. A level is a number in every grading style. */
function scoreOf(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): string {
  const cell = fieldsOf(assessmentCellValue(classId, studentId, pieceOf(classId, assessmentId) ?? {}));
  switch (cell['kind']) {
    case 'status':
      return textOf(cell['status']);
    case 'complete':
      return cell['mark'] === 'complete' ? 'Complete' : 'Incomplete';
    case 'points':
      return formatPoints(numberOf(cell['value']));
    case 'level':
      return formatLevelAs(null, numberOf(cell['value']) ?? 0, 'proficiency');
    case 'dibels':
      return cell['dibels'] ? textOf(cell['text']) : '';
    default:
      return '';
  }
}

/** Points without their total, so a spreadsheet can add them up. */
function averageOf(classId: ClassId, assessmentId: AssessmentId): string {
  const piece = pieceOf(classId, assessmentId) ?? {};
  const average: unknown = classColumnAverage(classId, everyone(classId), { assessment: piece });
  if (!average) return '';
  const { avg, pct, percent, mixed } = fieldsOf(average);
  const inPercent = isCompletionScored(piece) || (isPointsScored(piece) && mixed);
  if (inPercent) return `${wholePercent(numberOf(pct) ?? 0)}%`;
  if (isPointsScored(piece)) return formatPoints(oneDecimal(numberOf(avg) ?? 0));
  return formatColumnAverageLevel(classId, numberOf(avg) ?? 0, numberOf(percent) ?? 0, 'proficiency');
}

/** The course percent, or in a class without one, what the Overall level counts as. */
function finalOf(classId: ClassId, studentId: StudentId): Pick<StudentFigures, 'finalPercent' | 'letter'> {
  const { R, S } = fieldsOf(getCourseLetterData(classId, studentId));
  const overall = getOverallProficiency(classId, studentId);
  const percent = numberOf(R) ?? (overall > 0 ? oneDecimal(levelToPercent(classId, overall)) : null);
  return {
    finalPercent: percent === null ? '' : formatCoursePercent(classId, percent),
    letter: S ? `${textOf(S)} (${textOf(R)}%)` : '',
  };
}

export const readFigures = kept((classId: ClassId): ClassFigures => {
  const { folders } = readCompetencies(classId);
  const competencies = listOf(getSections(classId)).map(fieldsOf);
  const byPiece = (figure: (id: AssessmentId) => string): ByAssessment =>
    Object.fromEntries(readAssessments(classId).map(({ id }) => [id, figure(id)]));
  const students = readStudents(classId, 'lastName').map(({ id, firstName, lastName }) => ({
    name: `${firstName} ${lastName}`.trim(),
    folders: folders.map(folder => formatLevel(classId, getGroupProficiency(classId, id, folder.id), '')),
    competencies: competencies.map(row =>
      formatLevel(classId, getSectionProficiency(classId, id, textOf(row['id'])), ''),
    ),
    overall: readGrade(classId, id).text,
    ...finalOf(classId, id),
    scores: byPiece(piece => scoreOf(classId, id, piece)),
  }));
  return {
    className: textOf(fieldsOf(fieldsOf(COURSES)[classId])['name']),
    showsLetter: courseGradeMode(classId) !== 'proficiency',
    folders: folders.map(({ name }) => name),
    competencies: competencies.map(row => textOf(row['shortName']) || textOf(row['name'])),
    students,
    averages: byPiece(piece => averageOf(classId, piece)),
  };
});
