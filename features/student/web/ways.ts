import type { ReactNode } from 'react';
import { createContext, use } from 'react';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import type { AssessmentId, ClassId, ObservationId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import type { StudentTabId } from '../model/tabs.ts';

/** How a tab shows an observation, and what a press on it does there. */
export interface NoteCardAsks {
  /** The private notes showing, by key. */
  readonly uncovered: ReadonlySet<string>;
  readonly onShow: (key: string) => void;
  /** A press on its type, or on one of its tags. */
  readonly onType: (type: ObservationType) => void;
  readonly onTag: (name: string) => void;
}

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
  /** The box to write an observation of this student in and, when it is given, of one competency. */
  readonly noteBox: (mapLineId: RowId | null) => ReactNode;
  /** One observation, with what can be done to it. */
  readonly noteCard: (note: ClassObservation, asks: NoteCardAsks) => ReactNode;
  readonly showTab: (tab: StudentTabId, observation?: ObservationId) => void;
}

export const WaysContext = createContext<Ways | null>(null);

export function useWays(): Ways {
  const ways = use(WaysContext);
  if (!ways) throw new Error('A tab is drawn outside its page.');
  return ways;
}
