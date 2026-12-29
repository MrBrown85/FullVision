// What the Grader shows beside a mark: what the piece counts as, the grade in words, the Score box, and how this device
// keeps a rubric.
import { kept, keptForStudent, noteChoice } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import {
  assessmentCellValue,
  assessmentCourseWorth,
  formatPointsPercent,
  pieceTotal,
  pointsPossibleFor,
} from '../shared/calc.ts';
import { factoredPoints, formatFactor, formatPoints, parsePointsInput, PROF_LABELS } from '../shared/constants.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';
import { getPointsScore } from '../shared/data-scoring.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import { GraderQuiz } from '../shared/grader-quiz.ts';
import { refusedPointsText } from '../shared/points-typed.ts';
import type { Cell } from './marks.ts';
import { pieceOf } from './piece.ts';

// A copy of _countsAsText (teacher/assign-form-helpers.ts), held to it by tests/grader-words-same-as-today.test.js.
/** "Counts as 20 points in Labs (5 criteria).", or why it doesn't count. '' in a class with no course %. */
export const readCountsAs = kept((classId: ClassId, assessmentId: AssessmentId): string => {
  const worth = assessmentCourseWorth(classId, pieceOf(classId, assessmentId) ?? {});
  if (!worth) return '';
  if (worth.kind === 'uncategorized') return 'Has no category, so it doesn’t count toward the course %.';
  if (worth.kind === 'zero')
    return `Is in ${worth.category}, which is worth 0%, so it doesn’t count toward the course %.`;
  const where = worth.category ? ` in ${worth.category}` : ' toward the course %';
  const factor = `Factor ${formatFactor(worth.factor)}`;
  if (worth.kind === 'percent')
    return worth.factor === 1
      ? `Counts as one assessment${where}, the same as every other.`
      : `Counts ${formatPoints(worth.factor)} times${where} (${factor}).`;
  const parts = [
    worth.criteria ? `${worth.criteria} ${worth.criteria === 1 ? 'criterion' : 'criteria'}` : '',
    worth.factor === 1 ? '' : `${formatPoints(worth.base)} points, ${factor}`,
  ].filter(Boolean);
  const points = `${formatPoints(worth.points)} ${worth.points === 1 ? 'point' : 'points'}`;
  return `Counts as ${points}${where}${parts.length ? ` (${parts.join(', ')})` : ''}.`;
});

const GIVEN = ['level', 'points', 'complete', 'incomplete'] as const;

/** The grade given, in words, with the level its colour comes from: 0 for points, which take none. */
export interface Given {
  readonly kind: (typeof GIVEN)[number];
  /** "Developing (1.7)", with a percent where the class shows one; "7 of 10"; "Complete". */
  readonly words: string;
  readonly level: number;
}

// A copy of graderGrade (teacher/held-score.ts), held to it by tests/grader-words-same-as-today.test.js.
/** Kept under Missing and Excused too. Null when nothing is given. A reading benchmark gives no grade. */
export const readGiven = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Given | null => {
    const piece = pieceOf(classId, assessmentId) ?? {};
    const cell = fieldsOf(assessmentCellValue(classId, studentId, handBack(piece), true));
    const kind = oneOf(cell['mark'] ?? cell['kind'], GIVEN);
    const text = textOf(cell['text']);
    if (kind === 'complete') return { kind, words: 'Complete', level: 3 };
    if (kind === 'incomplete') return { kind, words: 'Incomplete', level: 1 };
    if (kind === 'points') return { kind, words: `${text} of ${numberOf(cell['outOf']) || totalOf(piece)}`, level: 0 };
    if (kind !== 'level') return null;
    const level = Math.max(1, Math.min(4, numberOf(cell['level']) ?? 0));
    return { kind, words: `${PROF_LABELS[level] ?? ''} (${text})`, level };
  },
);

type Fields = Readonly<Record<string, unknown>>;
const totalOf = (piece: Fields): number => numberOf(pieceTotal(piece)) || 100;

/** The Score box: what it holds, and what is beside it. */
export interface ScoreBox {
  /** "7.5", '' for no score. */
  readonly text: string;
  /** The student's own total, where a question was dropped for them. */
  readonly outOf: string;
  /** "75%", and "= 20 / 24" where the piece counts more or less than once. '' with no score. */
  readonly percent: string;
  readonly factored: string;
}

const boxTotal = ({ classId, studentId, assessmentId }: Cell): number =>
  numberOf(pointsPossibleFor(classId, studentId, handBack(pieceOf(classId, assessmentId) ?? {}))) || 100;

const pointsNow = ({ classId, studentId, assessmentId }: Cell): number | null =>
  numberOf(getPointsScore(classId, studentId, assessmentId));

const boxOf = (cell: Cell, points: number | null): ScoreBox => {
  const total = boxTotal(cell);
  const factored = factoredPoints(pieceOf(cell.classId, cell.assessmentId), points, total);
  return {
    text: points === null ? '' : formatPoints(points),
    outOf: formatPoints(total),
    percent: points === null ? '' : formatPointsPercent(points, total),
    factored: factored ? `= ${formatPoints(factored.points)} / ${formatPoints(factored.outOf)}` : '',
  };
};

export const readScoreBox = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): ScoreBox => {
    const cell = { classId, studentId, assessmentId };
    return boxOf(cell, pointsNow(cell));
  },
);

/** The same for what is being typed, before it is saved. */
export const scoreTyped = (cell: Cell, text: string): ScoreBox => boxOf(cell, parsePointsInput(text, boxTotal(cell)));

/** What was typed in the Score box, as points. A typo, or points that can't be a score, is the score it had. */
export interface PointsRead {
  readonly points: number | null;
  /** Said of points that can't be a score, naming `name`. '' for any other. */
  readonly problem: string;
}

export function readPoints(cell: Cell, text: string, name: string): PointsRead {
  const [total, now] = [boxTotal(cell), pointsNow(cell)];
  return { points: parsePointsInput(text, total, now), problem: refusedPointsText(text, total, now, name) };
}

/** Whether the piece has an online quiz, once lookForQuizzes has read it. */
export const hasQuiz = kept(
  (classId: ClassId, assessmentId: AssessmentId): boolean =>
    GraderQuiz.work(classId, assessmentId) !== null ||
    listOf(pieceOf(classId, assessmentId)?.['quizAssessing']).length > 0,
);

/** Whether a rubric's words show under its levels. auto: where there is room. One choice with the Assignments page's, on
    this device alone, and so is Hide Checklists. */
export type LevelWords = 'auto' | 'show' | 'hide';

export const readLevelWords = (): LevelWords => oneOf(getViewPref('rsg-words'), ['show', 'hide']) ?? 'auto';

export function setLevelWords(words: LevelWords): void {
  _safeLSSet('rsg-words', words === 'auto' ? '' : words);
  noteChoice();
}

export const hidesChecklists = (): boolean => getViewPref('rsg-checklists') === 'hide';
