// What Print Grades prints of a class, and how the teacher last printed it. Every grade is shared/calc.ts's.
import type { Assessment, Category } from './assessments.ts';
import { readAssessments, readCategories } from './assessments.ts';
import { kept } from './changes.ts';
import { fieldsOf, numberOf, oneOf, textOf } from './check.ts';
import type { SchoolClass, Term } from './classes.ts';
import { readTerms } from './classes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { passOn } from './passOn.ts';
import {
  assessmentCellValue,
  classColumnAverage,
  classGradeSummary,
  courseGradeMode,
  formatColumnAverageLevel,
  formatLevelAs,
  formatPointsPercent,
  getActiveTerm,
  getAssessmentOverallScore,
  oneDecimal,
  pieceTotal,
  setActiveTerm,
  studentGradeSummary,
  viewedReportTerm,
  wholePercent,
} from '../shared/calc.ts';
import { formatPoints, isCompletionScored, isPointsScored } from '../shared/constants.ts';
import { getConfig } from '../shared/data-course-list.ts';
import { courseBlockLabel, getReportingTerms } from '../shared/data-courses-terms.ts';
import { getViewPref, saveViewPref } from '../shared/data-term-ratings.ts';
import { COURSES } from '../shared/data.ts';
import { reportingTermsSchoolMatch } from '../shared/reporting-term-presets.ts';
import { pieceOf } from './piece.ts';
import type { Student } from './students.ts';
import { everyone, readStudents } from './students.ts';

const NONE = '—';

/** How a score prints: as a level, as a percent, or as it was marked. */
export type ScoresAs = 'proficiency' | 'percent' | 'points';

export interface PrintedScore {
  readonly text: string;
  /** M, EXC, ✓, ✗, or — for no score: what the key at the foot of the page explains. '' for a score. */
  readonly mark: string;
  readonly late: boolean;
}

export interface PrintedStudent extends Student {
  readonly final: string;
  readonly scores: Readonly<Record<AssessmentId, PrintedScore>>;
}

export interface PrintedWork extends Assessment {
  /** "/10", for points. */
  readonly total: string;
  readonly average: string;
}

export interface PrintedClass {
  /** '' unless its terms are a school's own. */
  readonly school: string;
  /** Without its block. */
  readonly className: string;
  /** "Block A". */
  readonly block: string;
  readonly teacher: string;
  readonly gradingStyle: SchoolClass['gradingStyle'];
  readonly terms: readonly Term[];
  readonly categories: readonly Category[];
  /** In the class's own order. */
  readonly work: readonly PrintedWork[];
  /** By last name. */
  readonly students: readonly PrintedStudent[];
  /** The class average of the final grades. */
  readonly final: string;
}

type Piece = Readonly<Record<string, unknown>>;

function scoreText(classId: ClassId, studentId: StudentId, piece: Piece, cell: Piece, as: ScoresAs): string {
  const value = numberOf(cell['value']) ?? 0;
  if (as !== 'points' && cell['kind'] === 'points') {
    if (as === 'percent') return formatPointsPercent(value, numberOf(cell['outOf']) ?? numberOf(pieceTotal(piece)));
    return formatLevelAs(classId, getAssessmentOverallScore(classId, studentId, textOf(piece['id'])) ?? 0, as);
  }
  if (as !== 'points' && cell['kind'] === 'level')
    return as === 'percent' ? textOf(cell['percentText']) : formatLevelAs(classId, value, as);
  return textOf(cell['text']);
}

function scoreOf(classId: ClassId, studentId: StudentId, piece: Piece, as: ScoresAs): PrintedScore {
  const cell = fieldsOf(assessmentCellValue(classId, studentId, piece));
  const kind = textOf(cell['kind']);
  return {
    text: scoreText(classId, studentId, piece, cell, as),
    mark: kind === 'none' ? NONE : kind === 'status' || kind === 'complete' ? textOf(cell['text']) : '',
    late: cell['late'] === true && ['points', 'level', 'complete'].includes(kind),
  };
}

function averageOf(classId: ClassId, piece: Piece, as: ScoresAs): string {
  const isDone = isCompletionScored(piece);
  const isInPoints = isDone || (isPointsScored(piece) && as !== 'proficiency');
  const column = { assessment: piece, ...(!isInPoints && { measure: 'level' }) };
  const average: unknown = classColumnAverage(classId, everyone(classId), column);
  if (!average) return NONE;
  const { avg, pct, percent, mixed } = fieldsOf(average);
  const mean = numberOf(avg) ?? 0;
  if (!isInPoints)
    return formatColumnAverageLevel(classId, mean, numberOf(percent) ?? 0, as === 'points' ? undefined : as);
  if (isDone || as === 'percent' || mixed) return `${wholePercent(numberOf(pct) ?? 0)}%`;
  return formatPoints(oneDecimal(mean));
}

/** Works out `read` as of a term's end, then puts back the term on screen. Nothing in `read` may be a kept read of a
 * grade: its answer would stay for the screen. */
function asOf<T>(classId: ClassId, term: string, read: () => T): T {
  const onScreen = numberOf(fieldsOf(getActiveTerm(classId))['ordinal']);
  setActiveTerm(classId, term);
  try {
    return read();
  } finally {
    setActiveTerm(classId, onScreen);
  }
}

/** Who a printed page is from: a report's too. */
export function headerOf(classId: ClassId): Pick<PrintedClass, 'school' | 'className' | 'block' | 'teacher'> {
  const row = fieldsOf(fieldsOf(COURSES)[classId]);
  const match = fieldsOf(reportingTermsSchoolMatch(getReportingTerms(classId)));
  return {
    school: textOf(fieldsOf(match['school'])['name']),
    className: textOf(row['name']),
    block: courseBlockLabel(row),
    teacher: textOf(fieldsOf(getConfig())['displayName']),
  };
}

/** The class with its grades as of the end of `term`, by number; anything else is the year so far. */
export const readPrintedClass = kept((classId: ClassId, as: ScoresAs, term: string): PrintedClass =>
  asOf(classId, term, () => {
    const pieces = readAssessments(classId).map(work => ({ work, piece: pieceOf(classId, work.id) ?? {} }));
    const students = readStudents(classId, 'lastName');
    const ids = students.map(({ id }) => id);
    return {
      ...headerOf(classId),
      gradingStyle: courseGradeMode(classId),
      terms: readTerms(classId),
      categories: readCategories(classId),
      work: pieces.map(({ work, piece }) => ({
        ...work,
        total: work.scoring === 'points' ? `/${formatPoints(work.outOf || 100)}` : '',
        average: averageOf(classId, piece, as),
      })),
      students: students.map(student => ({
        ...student,
        final: studentGradeSummary(classId, student.id, viewedReportTerm(classId)).text || NONE,
        scores: Object.fromEntries(pieces.map(({ work, piece }) => [work.id, scoreOf(classId, student.id, piece, as)])),
      })),
      final: classGradeSummary(classId, ids).text || NONE,
    };
  }),
);

/** The choices that open the way the teacher left them, for each class. */
export interface KeptPrinting {
  readonly paper: 'letter' | 'legal';
  readonly size: 'normal' | 'compact';
  /** What names a student. */
  readonly students: 'both' | 'name' | 'number';
  readonly sortBy: 'last' | 'first' | 'number';
  readonly finalGrade: boolean;
  readonly average: boolean;
  readonly late: boolean;
}

/** Reports prints the class on the same paper. */
const paperKey = (classId: ClassId) => `gb-report-paper-${classId}`;
/** Kept on the device for every class before each had its own; read until the class is next printed. */
const DEVICE_KEY = 'grades-print-options';

export function readKeptPrinting(classId: ClassId): KeptPrinting {
  const text = textOf(getViewPref(`${DEVICE_KEY}-${classId}`) ?? getViewPref(DEVICE_KEY));
  const was = fieldsOf(text && JSON.parse(text));
  return {
    paper: oneOf(getViewPref(paperKey(classId)), ['legal']) ?? 'letter',
    size: oneOf(was['size'], ['compact']) ?? 'normal',
    students: oneOf(was['students'], ['name', 'number']) ?? 'both',
    sortBy: oneOf(was['sortBy'], ['first', 'number']) ?? 'last',
    finalGrade: was['finalGrade'] !== false,
    average: was['average'] !== false,
    late: was['late'] !== false,
  };
}

export function keepPrinting(classId: ClassId, choices: KeptPrinting): void {
  passOn('keepPrinting', classId, choices);
  const { paper, size, students, sortBy, finalGrade, average, late } = choices;
  const [key, text] = [
    `${DEVICE_KEY}-${classId}`,
    JSON.stringify({ size, students, sortBy, finalGrade, average, late }),
  ];
  if (paper !== readKeptPrinting(classId).paper) saveViewPref(paperKey(classId), paper === 'letter' ? null : paper);
  if (text !== getViewPref(key)) saveViewPref(key, text);
}
