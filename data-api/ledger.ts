// How far marking a piece of points or Complete/Incomplete work has come, over the students it was given to, and for points
// how the scores stand. The rules are today's (teacher/assign-ledger.ts): Missing counts as 0, and Excused is left out.
import { readAssessment } from './assessments.ts';
import { readGivenTo } from './blocks.ts';
import { kept } from './changes.ts';
import { numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { formatPointsPercent, medianOf, pieceTotal } from '../shared/calc.ts';
import { formatPoints } from '../shared/constants.ts';
import { readMark } from './marks.ts';
import { pieceOf } from './piece.ts';

/** "7.5 / 10" each, but the average, a percent. */
export interface LedgerFigures {
  readonly average: string;
  readonly median: string;
  readonly lowest: string;
  readonly highest: string;
}

/** Missing and Excused students are in none of the counts. */
export interface Ledger {
  readonly marked: number;
  readonly complete: number;
  readonly incomplete: number;
  readonly unmarked: number;
  /** Null until someone counts, and on Complete/Incomplete work. */
  readonly figures: LedgerFigures | null;
}

export const readLedger = kept((classId: ClassId, assessmentId: AssessmentId): Ledger => {
  const marks = readGivenTo(classId, assessmentId).map(studentId => readMark({ classId, studentId, assessmentId }));
  const open = marks.filter(({ locked }) => !locked);
  const points = open.flatMap(mark => (mark.points === null ? [] : [mark.points]));
  const [complete, incomplete] = [true, false].map(is => open.filter(mark => mark.complete === is).length);
  const marked = points.length + (complete ?? 0) + (incomplete ?? 0);
  const counted = [...points, ...marks.filter(({ status }) => status === 'missing').map(() => 0)];
  const total = numberOf(pieceTotal(pieceOf(classId, assessmentId))) || 100;
  const outOf = (value: number) => `${textOf(formatPoints(value))} / ${textOf(formatPoints(total))}`;
  const isPoints = readAssessment(classId, assessmentId)?.scoring === 'points';
  return {
    marked,
    complete: complete ?? 0,
    incomplete: incomplete ?? 0,
    unmarked: open.length - marked,
    figures:
      isPoints && counted.length
        ? {
            average: textOf(formatPointsPercent(counted.reduce((sum, each) => sum + each, 0) / counted.length, total)),
            median: outOf(numberOf(medianOf(counted)) ?? 0),
            lowest: outOf(Math.min(...counted)),
            highest: outOf(Math.max(...counted)),
          }
        : null,
  };
});
