// Grades as the class shows them. All of it comes from layer/grades, in the class's grading style: a screen draws these
// words and never works out or formats a grade.
import { cellOf, givenOn } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { overallShown } from '../layer/grades/overall.ts';
import { readingsOn } from '../layer/grades/reading.ts';
import { classWord, NONE } from '../layer/grades/words.ts';
import { MOST_CREDIT } from '../layer/limits.ts';
import { DIBELS_LEVELS } from '../shared/constants.ts';
import { kept, keptForStudent } from './changes.ts';
import { basisOf, classGrades, onPiece } from './classGrades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { isSeparate } from './separate.ts';

/** A grade's words, and the level from 0 to 4 its colour comes from (0: none). */
export interface Shown {
  readonly text: string;
  readonly level: number;
}

const KINDS = ['none', 'level', 'points', 'complete', 'incomplete', 'missing', 'excused', 'dibels'] as const;

export interface CellShown extends Shown {
  readonly kind: (typeof KINDS)[number];
  /** The text on its own lines: a class that shows both grades has the level, then its percent. */
  readonly lines: readonly string[];
  /** "Proficient", for a level in a class that uses the words. */
  readonly word: string;
  readonly late: boolean;
  /** A student's own total, where a question was dropped for them. Null when it is the assessment's. */
  readonly outOf: number | null;
  /** More than extra credit allows, or a level above 4: the mark is worth checking. */
  readonly outOfRange: boolean;
  /** In a pair or group, but graded on their own. */
  readonly separate: boolean;
}

/** The student's grade in the class, for the term on screen: IE or No Letter Grade where that report says so. '' when they
    have none yet. */
export const readGrade = kept((classId: ClassId, studentId: StudentId): Shown => {
  const grades = classGrades(classId);
  return grades ? overallShown(grades, studentId, basisOf(classId, studentId)) : { text: '', level: 0 };
});

/** A reading benchmark's level by its colour: Above, Core, Strategic, Intensive. */
const READINGS = ['intensive', 'strategic', 'core', 'above'] as const;

const WORDS = { none: NONE, missing: 'M', excused: 'EXC', complete: '✓', incomplete: '✗' } as const;

type Own = Pick<CellShown, 'kind' | 'text' | 'level'> & Partial<CellShown>;

function readingShown(grades: Grades, studentId: StudentId, piece: Piece): Own {
  const latest = readingsOn(grades, studentId, piece).at(-1);
  if (!latest) return { kind: 'dibels', text: NONE, level: 0 };
  return { kind: 'dibels', text: DIBELS_LEVELS[latest.level].label, level: READINGS.indexOf(latest.level) + 1 };
}

function shownOf(grades: Grades, studentId: StudentId, piece: Piece): Own {
  const cell = cellOf(grades, studentId, piece);
  const { kind } = cell;
  if (kind === 'none' && piece.scoring === 'reading') return readingShown(grades, studentId, piece);
  if (kind === 'points') {
    const { points, outOf, level, text } = cell;
    return { kind, text, level, outOf, outOfRange: points > (outOf ?? piece.outOf) * MOST_CREDIT };
  }
  if (kind !== 'level') return { kind, text: WORDS[kind], level: 0 };
  const { value, level, text } = cell;
  return { kind, text, level, word: classWord(grades.of, level), outOfRange: value > 4 };
}

const NOTHING: CellShown = {
  kind: 'none',
  text: '',
  lines: [],
  level: 0,
  word: '',
  late: false,
  outOf: null,
  outOfRange: false,
  separate: false,
};

/** What the Gradebook shows for one student on one assessment. */
export const readCellShown = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CellShown =>
    onPiece(classId, assessmentId, NOTHING, (grades, piece) => {
      const shown = shownOf(grades, studentId, piece);
      return {
        ...NOTHING,
        ...shown,
        lines: shown.text.split(' · '), // the two halves of "3.3 · 78%", which a narrow column stacks
        late: grades.mark(studentId, piece).status === 'late',
        separate: isSeparate({ classId, studentId, assessmentId }),
      };
    }),
);

/** The grade kept under Missing or Excused, as the class shows it. '' for none. */
export const readKeptText = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): string =>
    onPiece(classId, assessmentId, '', (grades, piece) => {
      const given = givenOn(grades, studentId, piece);
      if (given.kind === 'level' || given.kind === 'points') return given.text;
      return given.kind === 'complete' || given.kind === 'incomplete' ? WORDS[given.kind] : '';
    }),
);

/** "Proficient". '' in a class that shows no level words. */
export function levelWordIn(classId: ClassId, level: number): string {
  const grades = classGrades(classId);
  return grades ? classWord(grades.of, level) : '';
}
