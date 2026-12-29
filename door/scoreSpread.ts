// How a points piece's scores spread from none of its total to all of it, in bands and student by student.
import type { ScoreSpread } from '../data-api/scoreSpread.ts';
import { columnSpread, levelPoints, pointsBands } from '../layer/grades/column.ts';
import { oneDecimal } from '../layer/grades/numbers.ts';
import { pointsText } from '../layer/grades/words.ts';
import { kept } from './changes.ts';
import { onPiece } from './classGrades.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { idsIn } from './overall.ts';
import { levelsInOrder, readLevelCounts } from './results.ts';

export type { ScoreSpread, SpreadDot, SpreadMark } from '../data-api/scoreSpread.ts';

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
