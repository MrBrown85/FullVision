import type { AssessmentId } from '../../../data-api/ids.ts';
import type { WorkAsked } from '../model/asked.ts';
import type { BulkAsked } from '../model/bulk.ts';

/** The page as it is left for an assessment's form, to come back to. */
export interface PageKept {
  readonly asked: WorkAsked;
  readonly bulk: BulkAsked;
  /** The bar selected in the calendar. */
  readonly selected: AssessmentId | null;
  readonly scroll: number;
}
