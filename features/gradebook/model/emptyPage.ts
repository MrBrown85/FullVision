// What the Gradebook says in place of the grid when there is nothing to put in it.
import type { ClassState } from '../../../data-api/classes.ts';

/** What its button does; null for no button. */
type WayOut = 'addStudents' | 'clearFilters' | 'clearSearch' | 'showAllStudents' | 'tryAgain';

export interface EmptyPage {
  readonly text: string;
  readonly wayOut: WayOut | null;
}

/** How many there are in the class, and how many the filters and the search leave. */
interface Counts {
  /** Why the class could not be opened, which is not the same as empty. '' when it could. */
  readonly problem: string;
  /** Whether what is here is all there is. */
  readonly state: ClassState;
  /** Whether asking the server again may help. */
  readonly canTryAgain: boolean;
  readonly students: number;
  readonly assessments: number;
  readonly shownStudents: number;
  readonly shownAssessments: number;
}

/** Said of a class with no students or no assessments here, until it is known that it has none. As Class Settings and
    Observations say it. */
const NOT_KNOWN = {
  coming: 'Loading this class…',
  unchecked: 'Checking for updates…',
  failed: 'This Class Didn’t Load',
  here: null,
  offline: null,
} as const;

export function emptyPage(counts: Counts, search: string): EmptyPage | null {
  const wayOut = counts.state === 'failed' && counts.canTryAgain ? 'tryAgain' : null;
  if (counts.problem) return { text: counts.problem, wayOut };
  const notKnown = NOT_KNOWN[counts.state];
  if (notKnown && !(counts.students && counts.assessments)) return { text: notKnown, wayOut };
  const words = search.trim();
  if (!counts.students)
    return {
      text: counts.assessments ? 'No students in this class yet.' : 'This class has no students or assessments yet.',
      wayOut: 'addStudents',
    };
  if (!counts.assessments)
    return { text: 'No assessments in this class yet. Add one with + New Assessment.', wayOut: null };
  if (!counts.shownAssessments) return { text: 'No assessments match these filters.', wayOut: 'clearFilters' };
  if (counts.shownStudents) return null;
  return words
    ? { text: `No students match “${words}”.`, wayOut: 'clearSearch' }
    : { text: 'None of these students are in this class.', wayOut: 'showAllStudents' };
}
