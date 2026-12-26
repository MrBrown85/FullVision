// Deleting work and modules: what each asks first, in today's words, and what the page says after
// (teacher/recently-deleted-ui.ts, teacher/assign-modules.ts).
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { readDeleteWords } from '../../../data-api/deleteWords.ts';
import type { AssessmentId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import type { DeletedRubric } from '../../../data-api/deletedRubrics.ts';
import type { DeletedWork } from '../../../data-api/recentlyDeleted.ts';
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

/** Null when it is gone. */
export function askDelete(classId: ClassId, id: AssessmentId): DeleteQuestion | null {
  const words = readDeleteWords(classId, id);
  return words && { title: words.title, message: words.message, yes: words.yes, isDanger: true };
}

/** Moves it to Recently Deleted. */
export function workDeleted(classId: ClassId, id: AssessmentId): Told | null {
  const words = readDeleteWords(classId, id);
  return words && done(words.done, deleteWork(classId, id));
}

export const askForever = (work: DeletedWork): DeleteQuestion => ({
  title: `Delete “${work.title}” Forever?`,
  message: 'Its scores, comments and the work students sent can’t come back.',
  yes: 'Delete Forever',
  isDanger: true,
});

export const askRubricForever = (rubric: DeletedRubric): DeleteQuestion => ({
  title: `Delete “${rubric.title}” Forever?`,
  message: 'Its scores and comments can’t come back.',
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
