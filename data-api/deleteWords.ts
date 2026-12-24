// What deleting an assessment asks first, and what is said after, on every page that offers it. Today's words
// (teacher/recently-deleted-ui.ts).
import { kept } from './changes.ts';
import { readAssignments } from './classAssignments.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { readCopiesThere } from './otherClasses.ts';

export interface DeleteWords {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  /** "Deleted “Lab 3”". */
  readonly done: string;
}

const listed = (names: readonly string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');

/** Null when it is gone. */
export const readDeleteWords = kept((classId: ClassId, id: AssessmentId): DeleteWords | null => {
  const work = readAssignments(classId).find(each => each.id === id);
  if (!work) return null;
  const title = work.title || 'this assessment';
  const copies = (readCopiesThere(classId)[id] ?? []).map(({ name }) => name);
  const also = copies.length ? ` It is also in ${listed(copies)}; that copy stays.` : '';
  return {
    title: `Delete “${title}”?`,
    message: `It moves to Recently Deleted with its scores and the work students sent. You can restore it there for 30 days.${also}`,
    yes: 'Delete',
    done: `Deleted “${title}”`,
  };
});
