import type { ClassDetails } from '../../../data-api/classDetails.ts';

/** What every tab is given. The class is read, and another one starts the tab afresh. */
export interface TabProps {
  readonly of: ClassDetails;
  /** Today's Class Settings, on this class and tab. */
  readonly today: string;
}
