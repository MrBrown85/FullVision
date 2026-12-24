// What Class Settings deletes for good: an archived class, and a student who was withdrawn. Nothing here has an Undo, so
// the page asks first, with what `hasPhotos` says. A course keeps its scores: deleting one is mapChanges.ts's.
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import { fieldsOf, listOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { studentIdNow } from './ids.ts';
import './layer.ts';
import { isCourseArchived } from '../shared/data-course-list.ts';
import { deleteCourseData } from '../shared/data-courses-terms.ts';
import { getReturnSettings } from '../shared/data-draft-returned.ts';
import { getCourseSubmissions, readStudentWorkForDelete } from '../shared/data-student-work.ts';
import { deleteWithdrawnStudent } from '../shared/data-withdrawn.ts';

/** Whether photos of student work would go too: the class's, or one student's. True when that can't be told. */
export async function hasPhotos(classId: ClassId, studentId: StudentId | null): Promise<boolean> {
  const read = readStudentWorkForDelete(classId);
  if (read && fieldsOf(await read)['known'] !== true) return true;
  if (!getReturnSettings(classId).student_page) return false;
  const who = studentId && studentIdNow(studentId);
  return listOf(fieldsOf(getCourseSubmissions(classId))['submissions'])
    .map(fieldsOf)
    .some(sent => listOf(sent['files']).length > 0 && (!who || sent['enrollment_id'] === who));
}

/** Only an archived class. It goes from this device once the server has taken it: false, and nothing has gone, when it
 * hasn't. The server erases it 30 days later. */
export async function deleteClass(classId: ClassId): Promise<boolean> {
  if (!may(classId, 'manage') || !isCourseArchived(classId)) return false;
  try {
    await deleteCourseData(classId);
    return true;
  } catch {
    return false;
  } finally {
    noteChoice();
  }
}

/** Only a withdrawn student, with everything they have in this class. False when they aren't among them. */
export function deleteStudent(classId: ClassId, studentId: StudentId): boolean {
  if (!may(classId, 'manage')) return false;
  const isDeleted = Boolean(deleteWithdrawnStudent(classId, studentIdNow(studentId)));
  noteChoice();
  return isDeleted;
}
