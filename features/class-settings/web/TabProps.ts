import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { StudentOrder } from '../../../data-api/classStudents.ts';

/** How the Students table is looked at. It stays through the other tabs and classes, as long as the page is open. */
export interface Looking {
  readonly find: string;
  readonly order: StudentOrder;
}

/** What every tab is given. The class is read, and another one starts the tab afresh. */
export interface TabProps {
  readonly of: ClassDetails;
  /** Today's Class Settings, on this class and tab. */
  readonly today: string;
  readonly looking: Looking;
  readonly onLook: (looking: Looking) => void;
}
