// What Print Grades prints of a class, and how the teacher last printed it. Every grade is layer/grades'.
import { fieldsOf, oneOf } from '../data-api/check.ts';
import { passOn } from '../data-api/passOn.ts';
import { cellOf } from '../layer/grades/cell.ts';
import { averageLevelText, columnAverage } from '../layer/grades/column.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { oneDecimal } from '../layer/grades/numbers.ts';
import { classShown, overallShown } from '../layer/grades/overall.ts';
import { readingsOn } from '../layer/grades/reading.ts';
import { pointsPercent } from '../layer/grades/scale.ts';
import { figure, NONE, percentText, pointsText } from '../layer/grades/words.ts';
import { DIBELS_LEVELS } from '../shared/constants.ts';
import { courseBlockLabel } from '../shared/data-courses-terms.ts';
import { reportingTermsSchoolMatch } from '../shared/reporting-term-presets.ts';
import type { Assessment, Category } from './assessments.ts';
import { readAssessments, readCategories } from './assessments.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { SchoolClass, Term } from './classes.ts';
import { readTerms } from './classes.ts';
import type { ClassId, StudentId, AssessmentId } from './ids.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';
import { savedTeacher } from './session.ts';
import { storedTerms } from './storedTerms.ts';
import type { Student } from './students.ts';
import { readStudents } from './students.ts';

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

const MARKS = { none: NONE, missing: 'M', excused: 'EXC', complete: '✓', incomplete: '✗' } as const;

/** A reading benchmark's: the latest one's level, as a word. */
function readingOf(grades: Grades, studentId: StudentId, piece: Piece): PrintedScore {
  const reading = readingsOn(grades, studentId, piece).at(-1);
  return { text: reading ? DIBELS_LEVELS[reading.level].label : NONE, mark: '', late: false };
}

function scoreOf(grades: Grades, studentId: StudentId, piece: Piece, as: ScoresAs): PrintedScore {
  const cell = cellOf(grades, studentId, piece);
  const late = grades.mark(studentId, piece).status === 'late';
  if (piece.scoring === 'reading' && cell.kind === 'none') return readingOf(grades, studentId, piece);
  if (cell.kind === 'points') {
    const percent = pointsPercent(cell.points, cell.outOf ?? piece.outOf);
    const level = cell.level ? figure(cell.level) : NONE;
    return { text: { points: cell.text, percent: percentText(percent), proficiency: level }[as], mark: '', late };
  }
  if (cell.kind === 'level') {
    const texts = { points: cell.text, percent: percentText(cell.percent), proficiency: figure(cell.value) };
    return { text: texts[as], mark: '', late };
  }
  const mark = MARKS[cell.kind];
  return { text: mark, mark, late: late && (cell.kind === 'complete' || cell.kind === 'incomplete') };
}

function averageOf(grades: Grades, students: readonly StudentId[], piece: Piece, as: ScoresAs): string {
  const isDone = piece.scoring === 'complete';
  const isInPoints = isDone || (piece.scoring === 'points' && as !== 'proficiency');
  const average = columnAverage(grades, students, { piece, isInLevels: !isInPoints });
  if (!average) return NONE;
  const { value, percent, isMixed } = average;
  if (isInPoints) return isDone || as === 'percent' || isMixed ? percentText(percent) : pointsText(oneDecimal(value));
  if (as === 'points' || !(value > 0)) return averageLevelText(grades.of, value, percent);
  return as === 'percent' ? percentText(percent) : figure(value);
}

/** Who a printed page is from: a report's too. The school is told by its reporting terms. */
export function headerOf(classId: ClassId): Pick<PrintedClass, 'school' | 'className' | 'block' | 'teacher'> {
  const row = layer().things.read(classId, 'class', classId);
  return {
    school: reportingTermsSchoolMatch(storedTerms(classId))?.school.name ?? '',
    className: row?.name ?? '',
    block: courseBlockLabel(row),
    teacher: savedTeacher()?.name ?? '',
  };
}

/** The class with its grades as of the end of `term`, by number; anything else is the year so far. */
export const readPrintedClass = kept((classId: ClassId, as: ScoresAs, term: string): PrintedClass => {
  const terms = readTerms(classId);
  const report = terms.find(({ number }) => String(number) === term) ?? null;
  const grades = classGrades(classId, report?.ends || null);
  const students = readStudents(classId, 'lastName');
  const pieces = readAssessments(classId).map(work => ({
    work,
    piece: grades?.of.work.find(({ id }) => id === work.id),
  }));
  const none: PrintedScore = { text: NONE, mark: NONE, late: false };
  const basisOf = (student: StudentId) =>
    report ? layer().reports.read(classId, { student, report: report.number }).basis : 'grade';
  return {
    ...headerOf(classId),
    gradingStyle: grades?.of.style ?? 'proficiency',
    terms,
    categories: readCategories(classId),
    work: pieces.map(({ work, piece }) => ({
      ...work,
      total: work.scoring === 'points' ? `/${pointsText(work.outOf || 100)}` : '',
      average: grades && piece ? averageOf(grades, idsIn(classId), piece, as) : NONE,
    })),
    students: students.map(student => ({
      ...student,
      final: (grades && overallShown(grades, student.id, basisOf(student.id)).text) || NONE,
      scores: Object.fromEntries(
        pieces.map(({ work, piece }) => [work.id, grades && piece ? scoreOf(grades, student.id, piece, as) : none]),
      ),
    })),
    final: (grades && classShown(grades, idsIn(classId)).text) || NONE,
  };
});

/** Reports prints the class on the same paper. */
const paperKey = (classId: ClassId) => `gb-report-paper-${classId}`;

const optionsKey = (classId: ClassId) => `grades-print-options-${classId}`;

export function readKeptPrinting(classId: ClassId): KeptPrinting {
  const { own } = layer();
  const was = fieldsOf(own?.choice(optionsKey(classId)));
  return {
    paper: oneOf(own?.choice(paperKey(classId)), ['legal']) ?? 'letter',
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
  const { paper, ...options } = choices;
  const { paper: before, ...had } = readKeptPrinting(classId);
  const { own } = layer();
  if (paper !== before) own?.choose(paperKey(classId), paper === 'letter' ? null : paper);
  const isSameAsBefore = Object.entries(had).every(([key, was]) => fieldsOf(options)[key] === was);
  if (!isSameAsBefore) own?.choose(optionsKey(classId), options);
}
