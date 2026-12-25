import type { Ask } from '../../../ui/useQuestion.tsx';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { StudentSort } from '../../../data-api/classStudents.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { TabId } from '../model/tabs.ts';

/** How the Students table is looked at. It stays through the other tabs and classes, as long as the page is open. */
export interface Looking {
  readonly find: string;
  readonly order: StudentSort;
}

export type Say = (words: string, onUndo?: () => void) => void;

/** What every tab is given. The class is read, and another one starts the tab afresh. */
export interface TabProps {
  readonly of: ClassDetails;
  /** Where students open their page, and the help site is: "https://fullvision.ca". */
  readonly site: string;
  readonly looking: Looking;
  readonly onLook: (looking: Looking) => void;
  /** The page's one question and one message. */
  readonly ask: Ask;
  readonly say: Say;
  /** Leaving the tab, the class or the page waits for this to say yes. Null lets it go. */
  readonly onGuard: (mayLeave: (() => Promise<boolean>) | null) => void;
  /** A step that takes the tab's place, as Re-link does: the path at the top then names the class. */
  readonly onStep: (isIn: boolean) => void;
  /** Another of the class's tabs. */
  readonly onTab: (tab: TabId) => void;
  readonly onOpenStudent: (studentId: StudentId) => void;
}
