// Grades as the class shows them. All of it comes from shared/calc.ts, in the class's grading style: a screen draws these
// words and never works out or formats a grade.
import { kept, keptForStudent } from './changes.ts';
import { fieldsOf, handBack, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { assessmentCellValue, levelWord, studentGradeSummary, viewedReportTerm } from '../shared/calc.ts';
import { isGradedSeparately } from '../shared/data-scoring.ts';
import { pieceOf } from './piece.ts';

/** A grade's words, and the level from 0 to 4 its colour comes from (0: none). */
export interface Shown {
  readonly text: string;
  readonly level: number;
}

const KINDS = ['none', 'level', 'points', 'complete', 'incomplete', 'missing', 'excused', 'dibels'] as const;
const STATUS_KINDS: Readonly<Record<string, string>> = { NS: 'missing', EXC: 'excused' };

/** A reading benchmark's level by its colour: Above, Core, Strategic, Intensive. */
const READINGS = ['intensive', 'strategic', 'core', 'above'] as const;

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

/** The two halves of "3.3 · 78%", which a narrow column stacks. */
const linesOf = (text: string): readonly string[] => text.split(' · ');

/** The student's grade in the class, for the term on screen: IE or No Letter Grade where that report says so. '' when they
    have none yet. */
export const readGrade = kept((classId: ClassId, studentId: StudentId): Shown => {
  const grade = fieldsOf(studentGradeSummary(classId, studentId, viewedReportTerm(classId)));
  return { text: textOf(grade['text']), level: numberOf(grade['level']) ?? 0 };
});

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
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CellShown => {
    const piece = pieceOf(classId, assessmentId);
    if (!piece) return NOTHING;
    const cell = fieldsOf(assessmentCellValue(classId, studentId, handBack(piece)));
    const kind = oneOf(STATUS_KINDS[textOf(cell['status'])] ?? cell['mark'] ?? cell['kind'], KINDS) ?? 'none';
    const text = textOf(cell['text']);
    const level = numberOf(cell['level']) ?? 0;
    const reading = oneOf(fieldsOf(cell['dibels'])['level'], READINGS);
    return {
      kind,
      text,
      lines: linesOf(text),
      level: reading ? READINGS.indexOf(reading) + 1 : level,
      word: kind === 'level' ? textOf(levelWord(classId, level)) : '',
      late: cell['late'] === true,
      outOf: numberOf(cell['outOf']),
      outOfRange: cell['outOfRange'] === true,
      separate: Boolean(isGradedSeparately(handBack(piece), studentId)),
    };
  },
);

/** The grade kept under Missing or Excused, as the class shows it. '' for none. */
export const readKeptText = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): string => {
    const piece = pieceOf(classId, assessmentId) ?? {};
    const cell = fieldsOf(assessmentCellValue(classId, studentId, handBack(piece), true));
    return cell['kind'] === 'none' || cell['kind'] === 'dibels' ? '' : textOf(cell['text']);
  },
);

/** "Proficient". '' in a class that shows no level words. */
export const levelWordIn = (classId: ClassId, level: number): string => textOf(levelWord(classId, level));
