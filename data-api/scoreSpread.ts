// How a points piece's scores spread from none of its total to all of it, in bands and student by student.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { classColumnSpread, formatPointsOutOf, oneDecimal, pointsBands } from '../shared/calc.ts';
import { formatPoints } from '../shared/constants.ts';
import { pieceOf } from './piece.ts';
import type { LevelCount } from './results.ts';
import { idsOf, readLevelCounts } from './results.ts';
import { everyone } from './students.ts';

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
  low === high ? textOf(formatPoints(low)) : `${textOf(formatPoints(low))}–${textOf(formatPoints(high))}`;

function bandOf(row: unknown): Band {
  const band = fieldsOf(row);
  const byLevel = fieldsOf(band['byLevel']);
  return {
    points: range(numberOf(band['lo']) ?? 0, numberOf(band['hi']) ?? 0),
    students: idsOf(band['ids']),
    parts: [1, 2, 3, 4]
      .map(level => ({ level, count: listOf(byLevel[level]).length }))
      .filter(({ count }) => count > 0),
  };
}

/** Null when it isn't scored in points, or nobody counts. Extra credit stands at the total. */
export const readScoreSpread = kept((classId: ClassId, assessmentId: AssessmentId): ScoreSpread | null => {
  const [students, piece] = [everyone(classId), pieceOf(classId, assessmentId) ?? {}];
  const spread = fieldsOf(classColumnSpread(classId, students, { assessment: piece }));
  const banded = spread['points'] === true ? pointsBands(classId, students, piece) : null;
  if (!banded) return null;
  const median = numberOf(spread['median']) ?? 0;
  const [ranges, max] = [fieldsOf(banded.levelRanges), numberOf(banded.max) ?? 1];
  const levels = readLevelCounts(classId, assessmentId);
  const placeOf = (points: number) => Math.min(max, points) / max;
  return {
    levels: levels.map(level => ({ ...level, points: textOf(ranges[level.level]) })),
    bands: listOf(banded.bands).map(bandOf),
    dots: listOf(spread['values']).map(row => {
      const each = fieldsOf(row);
      const [studentId, points] = [toStudentId(each['sid']), numberOf(each['value']) ?? 0];
      const level = levels.find(({ students: ids }) => ids.includes(studentId))?.level ?? 1;
      return {
        studentId,
        level,
        at: placeOf(points),
        words: textOf(formatPointsOutOf(points, numberOf(each['possible']))),
      };
    }),
    // Out of 4, two of the six fall on 2.
    ticks: [...new Set([0, 0.2, 0.4, 0.6, 0.8, 1].map(part => Math.round(max * part)))].map(points => ({
      at: points / max,
      words: textOf(formatPoints(points)),
    })),
    median: { at: placeOf(median), words: textOf(formatPoints(oneDecimal(median))) },
  };
});
