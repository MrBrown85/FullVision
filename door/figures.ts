// A class's grades as its spreadsheet takes them (the Gradebook's Export): figures, where the page has marks and colours.
import { cellOf } from '../layer/grades/cell.ts';
import { columnAverage } from '../layer/grades/column.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { oneDecimal } from '../layer/grades/numbers.ts';
import { readingsOn } from '../layer/grades/reading.ts';
import { percentOf } from '../layer/grades/scale.ts';
import { figure, levelText, percentText, pointsText } from '../layer/grades/words.ts';
import { DIBELS_LEVELS } from '../shared/constants.ts';
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { readCompetencies } from './competencies.ts';
import { shortHeadingOf } from './competencyNames.ts';
import { readGrade } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';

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

const CODES = { missing: 'NS', excused: 'EXC', complete: 'Complete', incomplete: 'Incomplete' } as const;

/** A score in full: "Complete", where the page has a tick. A level is a number in every grading style. */
function scoreOf(grades: Grades, studentId: StudentId, piece: Piece): string {
  const cell = cellOf(grades, studentId, piece);
  if (cell.kind === 'points') return cell.text;
  if (cell.kind === 'level') return figure(cell.value);
  if (cell.kind !== 'none') return CODES[cell.kind];
  const reading = readingsOn(grades, studentId, piece).at(-1);
  return reading ? DIBELS_LEVELS[reading.level].label : '';
}

/** Points without their total, so a spreadsheet can add them up. */
function averageOf(grades: Grades, students: readonly StudentId[], piece: Piece): string {
  const average = columnAverage(grades, students, { piece });
  if (!average) return '';
  if (piece.scoring === 'complete' || average.isMixed) return percentText(average.percent);
  if (average.isPoints) return pointsText(oneDecimal(average.value));
  // All Missing in a Letter class: it has no 0.0 level (Colin, 2026-11-03).
  return average.value > 0 ? figure(average.value) : percentText(average.percent);
}

/** The course percent, or for a student without one, what their Overall level counts as: in a Proficiency class, or where
    their only grade is a level set by hand. */
function finalOf(grades: Grades, studentId: StudentId) {
  const { percent, letter } = grades.course(studentId);
  const overall = grades.overall(studentId);
  const isProficiency = grades.of.style === 'proficiency';
  const own = percent ?? (overall > 0 ? grades.shown(percentOf(overall, grades.of.scale)) : null);
  return {
    finalPercent: own === null ? '' : `${own}%`,
    letter: !isProficiency && letter ? `${letter} (${percent}%)` : '',
  };
}

const NONE: ClassFigures = {
  className: '',
  showsLetter: false,
  folders: [],
  competencies: [],
  students: [],
  averages: {},
};

export const readFigures = kept((classId: ClassId): ClassFigures => {
  const grades = classGrades(classId);
  if (!grades) return NONE;
  const { folders } = readCompetencies(classId);
  const competencies = layer().things.list(classId, 'competency');
  const pieces = readAssessments(classId).flatMap(({ id }) => grades.of.work.find(piece => piece.id === id) ?? []);
  const byPiece = (read: (piece: Piece) => string): Readonly<Record<AssessmentId, string>> =>
    Object.fromEntries(pieces.map(piece => [piece.id, read(piece)]));
  const level = (value: number): string => (value > 0 ? levelText(grades.of, value) : '');
  return {
    className: layer().things.read(classId, 'class', classId)?.name ?? '',
    showsLetter: grades.of.style !== 'proficiency',
    folders: folders.map(({ name }) => name),
    competencies: competencies.map(shortHeadingOf),
    students: readStudents(classId, 'lastName').map(({ id, firstName, lastName }) => ({
      name: `${firstName} ${lastName}`.trim(),
      folders: folders.map(folder => level(grades.folder(id, folder.id))),
      competencies: competencies.map(each => level(grades.competency(id, each.id))),
      overall: readGrade(classId, id).text,
      ...finalOf(grades, id),
      scores: byPiece(piece => scoreOf(grades, id, piece)),
    })),
    averages: byPiece(piece => averageOf(grades, idsIn(classId), piece)),
  };
});
