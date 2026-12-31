// How a points piece's scores spread from none of its total to all of it, in bands and student by student.
import { columnSpread, levelPoints, pointsBands } from '../layer/grades/column.ts';
import { oneDecimal } from '../layer/grades/numbers.ts';
import { pointsText } from '../layer/grades/words.ts';
import { kept } from './changes.ts';
import { onPiece } from './classGrades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { idsIn } from './overall.ts';
import type { LevelCount } from './results.ts';
import { levelsInOrder, readLevelCounts } from './results.ts';

/** A level, with the points it takes: "25–32", or "under 25". */
interface SpreadLevel extends LevelCount {
  readonly points: string;
}

interface LevelPart {
  readonly level: number;
  readonly count: number;
}

/** The students within a tenth of the total. */
interface Band {
  /** "25–29". */
  readonly points: string;
  readonly students: readonly StudentId[];
  /** How many of them are at each level, the lowest first. */
  readonly parts: readonly LevelPart[];
}

/** A place on the way from no points, 0, to all of them, 1. */
export interface SpreadMark {
  readonly at: number;
  readonly words: string;
}

export interface SpreadDot extends SpreadMark {
  readonly studentId: StudentId;
  readonly level: number;
}

export interface ScoreSpread {
  /** In the class's order. */
  readonly levels: readonly SpreadLevel[];
  readonly bands: readonly Band[];
  readonly dots: readonly SpreadDot[];
  readonly ticks: readonly SpreadMark[];
  readonly median: SpreadMark;
}

const range = (low: number, high: number): string =>
  low === high ? pointsText(low) : `${pointsText(low)}–${pointsText(high)}`;

/** Null when it isn't scored in points, or nobody counts. Extra credit stands at the total. */
export const readScoreSpread = kept((classId: ClassId, assessmentId: AssessmentId): ScoreSpread | null =>
  onPiece(classId, assessmentId, null, (grades, piece) => {
    const spread = columnSpread(grades, idsIn(classId), { piece });
    const bands = spread ? pointsBands(grades, idsIn(classId), piece) : [];
    if (!spread || !bands.length) return null;
    const { outOf: most } = piece;
    const placeOf = (points: number): number => Math.min(most, points) / most;
    const ranges = levelPoints(grades.of, piece);
    const levels = readLevelCounts(classId, assessmentId);
    return {
      levels: levelsInOrder(classId).flatMap(({ level }) =>
        levels.filter(each => each.level === level).map(each => ({ ...each, points: ranges[level] ?? '' })),
      ),
      bands: bands.map(({ from, to, students }) => ({
        points: range(from, to),
        students: students.map(({ student }) => student),
        parts: [1, 2, 3, 4]
          .map(level => ({ level, count: students.filter(each => each.level === level).length }))
          .filter(({ count }) => count > 0),
      })),
      dots: spread.each.map(({ student, value, outOf, level }) => ({
        studentId: student,
        level,
        at: placeOf(value),
        words: `${pointsText(value)} / ${pointsText(outOf)}`,
      })),
      // Out of 4, two of the six fall on 2.
      ticks: [...new Set([0, 0.2, 0.4, 0.6, 0.8, 1].map(part => Math.round(most * part)))].map(points => ({
        at: points / most,
        words: pointsText(points),
      })),
      median: { at: placeOf(spread.median.value), words: pointsText(oneDecimal(spread.median.value)) },
    };
  }),
);
