// What the Competencies view shows in a cell: a level on one row of the work, or the score on the whole of it.
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Marked } from '../layer/grades/marked.ts';
import { competencyLevel, rubricLevel } from '../layer/grades/piece.ts';
import type { Scale } from '../layer/grades/scale.ts';
import { fillOf, pointsPercent } from '../layer/grades/scale.ts';
import { figure, percentText, pointsText, stepName, stepText } from '../layer/grades/words.ts';
import { parsePointsInput } from '../shared/constants.ts';
import { kept } from './changes.ts';
import { keyOf, onPiece } from './classGrades.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';

export interface RowShown {
  /** "3+", '' for none. */
  readonly text: string;
  readonly level: number;
  /** "Proficient +". */
  readonly word: string;
  /** Its criteria disagree, so this is the lowest. */
  readonly mixed: boolean;
  /** Scored by the whole rubric, whose criteria come to this percent. '' for any other row. */
  readonly wholePercent: string;
}

export interface PointsShown {
  /** "33.5". */
  readonly points: string;
  readonly outOf: string;
  /** "83.8%". */
  readonly percent: string;
  /** Over the total: extra credit. */
  readonly bonus: boolean;
}

const BLANK: RowShown = { text: '', level: 0, word: '', mixed: false, wholePercent: '' };

/** A competency a rubric is about has the level its criteria come to. Any other row has the one it was given. */
function levelAt(piece: Piece, marked: Marked, key: string, scale: Scale) {
  const competency = [...(piece.rubric?.rows ?? []), ...(piece.rubric ? [piece.rubric] : [])]
    .flatMap(({ competencies }) => competencies)
    .find(id => id === key);
  if (competency) return competencyLevel(piece, marked, competency, scale);
  const given = marked.levels.get(key);
  return given ? { ...given, isMixed: false } : null;
}

export const readRowShown = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId, rowId: RowId): RowShown =>
    onPiece(classId, assessmentId, BLANK, (grades, piece) => {
      const { scale } = grades.of;
      const marked = grades.mark(studentId, piece);
      const at = levelAt(piece, marked, keyOf(rowId), scale);
      if (!at) return BLANK;
      const isWhole = piece.rubric?.competencies.map(String).includes(rowId);
      const average = isWhole ? rubricLevel(piece.rubric?.rows ?? [], marked) : null;
      return {
        text: stepText(at.value),
        level: at.level,
        word: stepName(at.value),
        mixed: at.isMixed,
        wholePercent: average === null ? '' : percentText(fillOf(average)),
      };
    }),
);

const shown = (points: number, outOf: number): PointsShown => ({
  points: pointsText(points),
  outOf: pointsText(outOf),
  percent: `${figure(pointsPercent(points, outOf))}%`,
  bonus: points > outOf,
});

const totalOf = (piece: Piece, marked: Marked): number => (marked.ownOutOf ?? piece.outOf) || 100;

/** A student's points, out of their own total. Null when they have none. */
export const readPointsShown = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): PointsShown | null =>
    onPiece(classId, assessmentId, null, (grades, piece) => {
      const marked = grades.mark(studentId, piece);
      return piece.scoring !== 'points' || marked.score === null ? null : shown(marked.score, totalOf(piece, marked));
    }),
);

/** What points being typed would come to, before they are saved. Null for a blank box, or one that can't be a score. */
export const pointsTyped = ({ classId, studentId, assessmentId }: Cell, text: string): PointsShown | null =>
  onPiece(classId, assessmentId, null, (grades, piece) => {
    const total = totalOf(piece, grades.mark(studentId, piece));
    const points = parsePointsInput(text, total);
    return points === null ? null : shown(points, total);
  });
