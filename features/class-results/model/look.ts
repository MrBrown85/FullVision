// How the teacher has chosen to see the results. It holds while they look at the same work.
import type { ResultRow, ResultsBy } from '../../../data-api/resultRows.ts';
import type { Chart } from './spread.ts';

export interface ResultsLook {
  readonly by: ResultsBy;
  readonly chart: Chart;
}

export const FIRST_LOOK: ResultsLook = { by: 'rubric', chart: 'bars' };

/** A way to divide the results into rows. */
export interface ResultsWay {
  readonly id: ResultsBy;
  readonly name: string;
}

export const WAYS: readonly ResultsWay[] = [
  { id: 'rubric', name: 'by Rubric' },
  { id: 'competency', name: 'by Competency' },
];

type Rows = readonly ResultRow[];

/** The rows to show, and whether there is a choice: work with no rubric has its competencies alone. */
export function rowsBy(look: ResultsLook, rubric: Rows, competency: Rows) {
  const by: ResultsBy = look.by === 'competency' || !rubric.length ? 'competency' : 'rubric';
  const rows = by === 'rubric' ? rubric : competency;
  return { by, rows, hasBoth: rubric.length > 0 && competency.length > 0 };
}
