// Deleting work and modules: what each asks first, in today's words, and what the page says after
// (teacher/recently-deleted-ui.ts, teacher/assign-modules.ts).
import { readAssignments } from '../../../data-api/classAssignments.ts';
import type { AssessmentId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import { readCopiesThere } from '../../../data-api/otherClasses.ts';
import type { Deleted } from '../../../data-api/recentlyDeleted.ts';
import { deleteWork } from '../../../data-api/recentlyDeleted.ts';
import type { Told } from './told.ts';
import { done } from './told.ts';

export interface DeleteQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  /** It is red, and Cancel has the keyboard. */
  readonly isDanger: true;
}

const titleOf = (classId: ClassId, id: AssessmentId): string | null => {
  const work = readAssignments(classId).find(each => each.id === id);
  return work ? work.title || 'this assessment' : null;
};

const listed = (names: readonly string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');

/** Null when it is gone. */
export function askDelete(classId: ClassId, id: AssessmentId): DeleteQuestion | null {
  const title = titleOf(classId, id);
  if (title === null) return null;
  const copies = (readCopiesThere(classId)[id] ?? []).map(({ name }) => name);
  const also = copies.length ? ` It is also in ${listed(copies)}; that copy stays.` : '';
  return {
    title: `Delete “${title}”?`,
    message: `It moves to Recently Deleted with its scores and the work students sent. You can restore it there for 30 days.${also}`,
    yes: 'Delete',
    isDanger: true,
  };
}

/** Moves it to Recently Deleted. */
export function workDeleted(classId: ClassId, id: AssessmentId): Told | null {
  const title = titleOf(classId, id);
  return title === null ? null : done(`Deleted “${title}”`, deleteWork(classId, id));
}

export const askForever = ({ title, kind }: Deleted): DeleteQuestion => ({
  title: `Delete “${title}” Forever?`,
  message:
    kind === 'rubric'
      ? 'Its scores and comments can’t come back.'
      : 'Its scores, comments and the work students sent can’t come back.',
  yes: 'Delete Forever',
  isDanger: true,
});

/** Its work isn't deleted. All of it is counted, whatever a search or filter hides. */
export function askDeleteModule(classId: ClassId, id: ModuleId): DeleteQuestion {
  const count = readAssignments(classId).filter(({ moduleId }) => moduleId === id).length;
  return {
    title: 'Delete Module',
    message: count
      ? `${count} assessment(s) use this module. They will move to Ungrouped Assignments. Delete anyway?`
      : 'Delete this module?',
    yes: 'Delete',
    isDanger: true,
  };
}
