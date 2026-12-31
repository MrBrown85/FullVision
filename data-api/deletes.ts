// What Class Settings deletes for good: an archived class, and a student who was withdrawn. Nothing here has an Undo, so
// the page asks first, with what `hasPhotos` says.
import { may } from './access.ts';
import { readClass } from './classes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { hasFilesSent } from './pageSwitches.ts';

/** Whether photos of student work would go too: the class's, or one student's. */
export const hasPhotos = (classId: ClassId, studentId: StudentId | null): Promise<boolean> =>
  Promise.resolve(hasFilesSent(classId, studentId));

/** Only an archived class. It leaves every list at once, and its rows stay in the database. */
export function deleteClass(classId: ClassId): Promise<boolean> {
  if (!may(classId, 'manage') || !readClass(classId)?.archived) return Promise.resolve(false);
  layer().things.remove(classId, 'class', classId);
  return Promise.resolve(true);
}

/** Only a withdrawn student, with everything they have in this class. False when they aren't among them. */
export const deleteStudent = (classId: ClassId, studentId: StudentId): boolean =>
  may(classId, 'manage') && layer().students.deleteForGood(classId, studentId) !== null;
