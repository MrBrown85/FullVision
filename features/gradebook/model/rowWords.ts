// What a cell of the Competencies view says when it is pointed at, and what a screen reader reads out.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Column } from '../../../data-api/columns.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { PointsShown, RowShown } from '../../../data-api/rowGrades.ts';
import type { Student } from '../../../data-api/students.ts';

/** What a cell shows: a level on its row, or the points on the whole piece, under the piece's own status. */
export interface RowScore {
  readonly piece: CellShown;
  readonly level: RowShown;
  readonly points: PointsShown | null;
  readonly isDraft: boolean;
}

/** Why this level, where the rubric decides it. */
export function rowTip({ takes }: Column, { level, points, piece }: RowScore): string {
  if (piece.kind === 'complete') return piece.text === '✓' ? 'Complete' : 'Incomplete';
  if (points && piece.kind !== 'status') return `${points.points}/${points.outOf} (${points.percent})`;
  if (takes !== 'nothing') return '';
  if (level.wholePercent) return `Scored by the whole rubric: its criteria come to ${level.wholePercent}.`;
  return level.mixed ? 'The criteria on this competency disagree, so the lowest is shown.' : '';
}

function scoreWords({ piece, level, points }: RowScore, { takes }: Column): string {
  if (piece.kind === 'status') return piece.text === 'M' ? 'Missing' : 'Excused';
  if (piece.kind === 'complete') return piece.text === '✓' ? 'Complete' : 'Incomplete';
  if (points) return `${points.points} out of ${points.outOf}`;
  if (takes === 'piece') return piece.kind === 'none' ? 'No score' : piece.text;
  return level.text ? `${level.text}, ${level.word}` : 'No score';
}

/** "Mateo Cruz, Density Lab, QAP1: 3+, Proficient +, Late, Draft, not returned yet". */
export function rowSpoken(student: Student, { title }: Assessment, column: Column, cell: RowScore): string {
  const code = column.takes === 'piece' ? '' : `, ${column.name}`;
  const words = scoreWords(cell, column);
  const marks = [
    cell.piece.late && !['No score', 'Missing', 'Excused'].includes(words) && 'Late',
    cell.isDraft && 'Draft, not returned yet',
    column.takes === 'nothing' && 'scored on the rubric',
  ].filter(Boolean);
  return [`${student.name}, ${title}${code}: ${words}`, ...marks].join(', ');
}
