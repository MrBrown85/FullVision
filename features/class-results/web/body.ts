import type { Assessment } from '../../../data-api/assessments.ts';
import type { BlankStatus } from '../../../data-api/blanks.ts';
import type { ResultsLook } from '../model/look.ts';

/** What the results of any kind of work are given. */
export interface BodyProps {
  readonly assessment: Assessment;
  readonly look: ResultsLook;
  readonly onLook: (look: ResultsLook) => void;
  /** Blank cells were just marked. */
  readonly onMarked: (count: number, status: BlankStatus) => void;
}
