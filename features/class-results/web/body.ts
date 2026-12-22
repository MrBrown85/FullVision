import type { Assessment } from '../../../data-api/assessments.ts';
import type { BlankStatus } from '../../../data-api/blanks.ts';
import type { ResultsBy } from '../../../data-api/resultRows.ts';
import type { Chart } from '../model/spread.ts';

/** How the teacher has chosen to see the results. It holds while they look at the same work. */
export interface Look {
  readonly by: ResultsBy;
  readonly chart: Chart;
}

export const FIRST_LOOK: Look = { by: 'rubric', chart: 'bars' };

/** What the results of any kind of work are given. */
export interface BodyProps {
  readonly assessment: Assessment;
  readonly look: Look;
  readonly onLook: (look: Look) => void;
  /** Blank cells were just marked. */
  readonly onMarked: (count: number, status: BlankStatus) => void;
}
