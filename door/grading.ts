// What the Grader shows beside a mark: what the piece counts as, the grade in words, the Score box, and how this device
// keeps a rubric.
import { givenOn } from '../layer/grades/cell.ts';
import { pointsPercent } from '../layer/grades/scale.ts';
import { factored, nameOf, percentText, pointsText, wordLevel } from '../layer/grades/words.ts';
import { worthOf } from '../layer/grades/worth.ts';
import { formatFactor, parsePointsInput } from '../shared/constants.ts';
import { refusedPointsText } from '../shared/points-typed.ts';
import { kept, keptForStudent } from './changes.ts';
import { onPiece } from './classGrades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';

export { hidesChecklists, readLevelWords, setLevelWords } from '../data-api/gradingPrefs.ts';

const GIVEN = ['level', 'points', 'complete', 'incomplete'] as const;

/** The grade given, in words, with the level its colour comes from: 0 for points, which take none. */
export interface Given {
  readonly kind: (typeof GIVEN)[number];
  /** "Developing (1.7)", with a percent where the class shows one; "7 of 10"; "Complete". */
  readonly words: string;
  readonly level: number;
}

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

/** What was typed in the Score box, as points. A typo, or points that can't be a score, is the score it had. */
export interface PointsRead {
  readonly points: number | null;
  /** Said of points that can't be a score, naming `name`. '' for any other. */
  readonly problem: string;
}

/** Whether a rubric's words show under its levels. auto: where there is room. One choice with the Assignments page's, on
    this device alone, and so is Hide Checklists. */
export type LevelWords = 'auto' | 'show' | 'hide';

/** "Counts as 20 points in Labs (5 criteria).", or why it doesn't count. '' in a class with no course %. */
export const readCountsAs = kept((classId: ClassId, assessmentId: AssessmentId): string =>
  onPiece(classId, assessmentId, '', ({ of }, piece) => {
    const worth = worthOf(of, piece);
    if (!worth) return '';
    const { factor, rubric } = piece;
    const category = piece.category && layer().things.read(classId, 'category', piece.category);
    if (worth.kind === 'uncategorized') return 'Has no category, so it doesn’t count toward the course %.';
    if (worth.kind === 'zero')
      return `Is in ${category ? category.name : ''}, which is worth 0%, so it doesn’t count toward the course %.`;
    const where = category ? ` in ${category.name}` : ' toward the course %';
    const times = `Factor ${formatFactor(factor)}`;
    if (worth.kind === 'percent')
      return factor === 1
        ? `Counts as one assessment${where}, the same as every other.`
        : `Counts ${pointsText(factor)} times${where} (${times}).`;
    const criteria = piece.scoring === 'levels' ? (rubric?.rows.length ?? 0) : 0;
    const parts = [
      criteria ? `${criteria} ${criteria === 1 ? 'criterion' : 'criteria'}` : '',
      factor === 1 ? '' : `${pointsText(worth.base)} points, ${times}`,
    ].filter(Boolean);
    const points = `${pointsText(worth.points)} ${worth.points === 1 ? 'point' : 'points'}`;
    return `Counts as ${points}${where}${parts.length ? ` (${parts.join(', ')})` : ''}.`;
  }),
);

/** Kept under Missing and Excused too. Null when nothing is given. A reading benchmark gives no grade. */
export const readGiven = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Given | null =>
    onPiece(classId, assessmentId, null, (grades, piece) => {
      const given = givenOn(grades, studentId, piece);
      switch (given.kind) {
        case 'complete':
          return { kind: 'complete', words: 'Complete', level: 3 };
        case 'incomplete':
          return { kind: 'incomplete', words: 'Incomplete', level: 1 };
        case 'points':
          return {
            kind: 'points',
            words: `${given.text} of ${pointsText(given.outOf ?? (piece.outOf || 100))}`,
            level: 0,
          };
        case 'level': {
          const level = wordLevel(given.value);
          return { kind: 'level', words: `${nameOf(level)} (${given.text})`, level };
        }
        case 'none':
        case 'missing':
        case 'excused':
          return null;
      }
    }),
);

/** The student's own total, and what they have. */
const pointsNow = ({ classId, studentId, assessmentId }: Cell) =>
  onPiece(classId, assessmentId, { total: 100, points: null }, (grades, piece) => {
    const { ownOutOf, score } = grades.mark(studentId, piece);
    return { total: (ownOutOf ?? piece.outOf) || 100, points: piece.scoring === 'points' ? score : null };
  });

function boxOf({ classId, assessmentId }: Cell, points: number | null, total: number): ScoreBox {
  if (points === null) return { text: '', outOf: pointsText(total), percent: '', factored: '' };
  const times = onPiece(classId, assessmentId, null, (_, piece) => factored(piece, points, total));
  return {
    text: pointsText(points),
    outOf: pointsText(total),
    percent: percentText(pointsPercent(points, total)),
    factored: times ? `= ${pointsText(times.points)} / ${pointsText(times.outOf)}` : '',
  };
}

export const readScoreBox = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): ScoreBox => {
    const cell = { classId, studentId, assessmentId };
    const { points, total } = pointsNow(cell);
    return boxOf(cell, points, total);
  },
);

/** The same for what is being typed, before it is saved. */
export function scoreTyped(cell: Cell, text: string): ScoreBox {
  const { total } = pointsNow(cell);
  return boxOf(cell, parsePointsInput(text, total), total);
}

export function readPoints(cell: Cell, text: string, name: string): PointsRead {
  const { points, total } = pointsNow(cell);
  return { points: parsePointsInput(text, total, points), problem: refusedPointsText(text, total, points, name) };
}

/** Whether the piece has an online quiz. */
export const hasQuiz = kept((classId: ClassId, assessmentId: AssessmentId): boolean =>
  Boolean(layer().work.read(classId, assessmentId)?.quiz),
);
