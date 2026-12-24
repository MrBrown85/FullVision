// What the Gradebook says in place of the grid when there is nothing to put in it.
import type { ClassState } from '../../../data-api/classes.ts';
import type { NotRead } from '../../../data-api/notRead.ts';
import { CLASS_NOT_READ } from '../../../data-api/notRead.ts';

/** What its button does; null for no button. */
type WayOut = 'addStudents' | 'clearFilters' | 'clearSearch' | 'showAllStudents' | 'tryAgain';

export interface EmptyPage {
  readonly text: string;
  /** A line under it. '' for none. */
  readonly hint: string;
  readonly wayOut: WayOut | null;
}

/** How many there are in the class, and how many the filters and the search leave. */
interface Counts {
  /** Why the class could not be opened, which is not the same as empty. Null when it could. */
  readonly problem: NotRead | null;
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
  failed: null,
  here: null,
  offline: null,
} as const;

const says = (text: string, wayOut: WayOut | null): EmptyPage => ({ text, hint: '', wayOut });

export function emptyPage(counts: Counts, search: string): EmptyPage | null {
  const isMissing = !(counts.students && counts.assessments);
  const problem = counts.problem ?? (counts.state === 'failed' && isMissing ? 'failed' : null);
  if (problem) {
    const { title, hint } = CLASS_NOT_READ[problem];
    return { text: title, hint, wayOut: counts.state === 'failed' && counts.canTryAgain ? 'tryAgain' : null };
  }
  const notKnown = NOT_KNOWN[counts.state];
  if (notKnown && isMissing) return says(notKnown, null);
  const words = search.trim();
  if (!counts.students)
    return says(
      counts.assessments ? 'No students in this class yet.' : 'This class has no students or assessments yet.',
      'addStudents',
    );
  if (!counts.assessments) return says('No assessments in this class yet. Add one with + New Assessment.', null);
  if (!counts.shownAssessments) return says('No assessments match these filters.', 'clearFilters');
  if (counts.shownStudents) return null;
  return words
    ? says(`No students match “${words}”.`, 'clearSearch')
    : says('None of these students are in this class.', 'showAllStudents');
}
