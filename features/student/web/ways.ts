import { createContext, use } from 'react';
import type { AssessmentId, ClassId, ObservationId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { StudentTabId } from '../model/tabs.ts';

/** Where the page's tabs lead, and what opens over them. `opener` is the button pressed, which gets the keyboard back. */
export interface Ways {
  readonly classId: ClassId;
  readonly studentId: StudentId;
  /** "Ana". */
  readonly shortName: string;
  /** That a list is empty is said only of a class known to be whole. */
  readonly isWhole: boolean;
  /** An assessment's place in Assignments, at this student. */
  readonly assessmentPage: (id: AssessmentId) => string;
  readonly gradebookPage: string;
  readonly observationsPage: string;
  /** Class Settings, at one of its tabs. */
  readonly settingsPage: (tab: string) => string;
  /** The Grader on one piece, for this student only. With no `opener` to go back to, `onClosed` says where to. */
  readonly grade: (id: AssessmentId, opener: HTMLElement | null, onClosed?: () => void) => void;
  /** Add Observation, about this student and, when it is given, one competency. */
  readonly observe: (mapLineId: RowId | null, opener: HTMLElement) => void;
  readonly showTab: (tab: StudentTabId, observation?: ObservationId) => void;
}

export const WaysContext = createContext<Ways | null>(null);

export function useWays(): Ways {
  const ways = use(WaysContext);
  if (!ways) throw new Error('A tab is drawn outside its page.');
  return ways;
}
