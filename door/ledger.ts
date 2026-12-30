// How far marking a piece of points or Complete/Incomplete work has come, over the students it was given to, and for points
// how the scores stand. Missing counts as 0, and Excused is left out.
import type { Ledger } from '../data-api/ledger.ts';
import { mean, median } from '../layer/grades/numbers.ts';
import { pointsPercent } from '../layer/grades/scale.ts';
import { percentText, pointsText } from '../layer/grades/words.ts';
import { readAssessment } from './assessments.ts';
import { readGivenTo } from './blocks.ts';
import { kept } from './changes.ts';
import { fullMarks } from './fills.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { readMark } from './marks.ts';

export type { Ledger } from '../data-api/ledger.ts';

function figuresOf(points: readonly number[], total: number): Ledger['figures'] {
  const [average, middle] = [mean(points), median(points)];
  if (average === null || middle === null) return null;
  const outOf = (value: number): string => `${pointsText(value)} / ${pointsText(total)}`;
  return {
    average: percentText(pointsPercent(average, total)),
    median: outOf(middle),
    lowest: outOf(Math.min(...points)),
    highest: outOf(Math.max(...points)),
  };
}

export const readLedger = kept((classId: ClassId, assessmentId: AssessmentId): Ledger => {
  const marks = readGivenTo(classId, assessmentId).map(studentId => readMark({ classId, studentId, assessmentId }));
  const open = marks.filter(({ locked }) => !locked);
  const points = open.flatMap(mark => mark.points ?? []);
  const complete = open.filter(mark => mark.complete === true).length;
  const incomplete = open.filter(mark => mark.complete === false).length;
  const marked = points.length + complete + incomplete;
  const missing = marks.filter(({ status }) => status === 'missing').map(() => 0);
  const isPoints = readAssessment(classId, assessmentId)?.scoring === 'points';
  return {
    marked,
    complete,
    incomplete,
    unmarked: open.length - marked,
    figures: isPoints ? figuresOf([...points, ...missing], fullMarks(classId, assessmentId)) : null,
  };
});
