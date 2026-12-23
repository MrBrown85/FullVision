// What the Gradebook says in place of the grid when there is nothing to put in it.

/** What its button does; null for no button. */
type WayOut = 'addStudents' | 'clearFilters' | 'clearSearch' | 'showAllStudents';

export interface EmptyPage {
  readonly text: string;
  readonly wayOut: WayOut | null;
}

/** How many there are in the class, and how many the filters and the search leave. */
interface Counts {
  /** Why the class could not be opened, which is not the same as empty. '' when it could. */
  readonly problem: string;
  readonly students: number;
  readonly assessments: number;
  readonly shownStudents: number;
  readonly shownAssessments: number;
}

export function emptyPage(counts: Counts, search: string): EmptyPage | null {
  if (counts.problem) return { text: counts.problem, wayOut: null };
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
