// What Class Settings deletes, for the Mac: each asks in the web's words before it does, and the last word is the teacher's.
import { readStudentRows } from '../../../data-api/classStudents.ts';
import { readClass, readClassState } from '../../../data-api/classes.ts';
import { readClassMap } from '../../../data-api/classMap.ts';
import { hasPhotos } from '../../../data-api/deletes.ts';
import { readWithdrawn } from '../../../data-api/enrolment.ts';
import type { ClassId, StudentId, SubjectId } from '../../../data-api/ids.ts';
import { studentIdNow } from '../../../data-api/ids.ts';
import { undoImport } from '../../../data-api/importRoster.ts';
import { askForRemoved, saveMap } from '../../../data-api/mapChanges.ts';
import { deleteReflection, readReflections } from '../../../data-api/reflections.ts';
import { askDeleteClass, askDeleteStudent, askDeleteSubject } from '../model/deleting.ts';
import { undoneSaid } from '../model/importWords.ts';
import { LABELS } from '../model/labels.ts';
import type { SettingsQuestion } from '../model/moves.ts';
import { askDelete } from '../model/reflect.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';

export const askClassDeleted = async (classId: ClassId): Promise<SettingsQuestion> =>
  askDeleteClass(readClass(classId)?.name ?? '', await hasPhotos(classId, null));

interface StudentDeletion {
  readonly title: string;
  readonly words: string;
  /** Beside Download Records. */
  readonly keep: string;
  readonly yes: string;
}
/** Null when they aren't among the withdrawn. */
export async function askStudentDeleted(classId: ClassId, studentId: StudentId): Promise<StudentDeletion | null> {
  const student = readWithdrawn(classId).find(({ id }) => id === studentId);
  if (!student) return null;
  return askDeleteStudent(student.name, readClass(classId)?.name ?? '', await hasPhotos(classId, studentId));
}

/** What to ask, or what became of it. With neither, it is gone. */
interface Deletion {
  readonly asks: SettingsQuestion | null;
  /** Why it couldn't be deleted. */
  readonly says: string;
}
/** One that never held anything goes at once. Any other is asked about, and `subjectRemoved` takes the yes. */
export async function dropSubject(classId: ClassId, subject: SubjectId): Promise<Deletion> {
  // One removed on another device is known only to the server, and its scores would go with the course.
  const isKnown = await askForRemoved(classId);
  const asked = askDeleteSubject(classId, readClassState(classId), readClassMap(classId), subject);
  if (asked) return { asks: asked.question, says: '' };
  const isGone = isKnown && saveMap(classId, [{ kind: 'drop subject', id: subject }]);
  return { asks: null, says: isGone ? '' : LABELS.cantDeleteSubject };
}
/** Its competencies leave the class, and keep their scores. */
export function subjectRemoved(classId: ClassId, subject: SubjectId): boolean {
  const asked = askDeleteSubject(classId, readClassState(classId), readClassMap(classId), subject);
  return asked !== null && saveMap(classId, [asked.change]);
}

/** Those the import added are withdrawn, all but any with a card or work by now. Says how many, and who stays. */
export async function importUndone(classId: ClassId, added: readonly StudentId[]): Promise<string> {
  const names = new Map(readStudentRows(classId, 'lastName').map(row => [row.id, row.fullName]));
  const left = await undoImport(classId, added);
  return undoneSaid(
    added.length - left.length,
    left.map(id => names.get(studentIdNow(id)) ?? ''),
  );
}

export function askReflectionDeleted(classId: ClassId, id: string): Deletion {
  const reflection = readReflections(classId)?.find(each => each.id === id);
  if (!reflection) return { asks: null, says: REFLECT_LABELS.cantDelete };
  if (reflection.hasAnswers) return { asks: null, says: REFLECT_LABELS.answeredNoDelete };
  const { title, message, yes } = askDelete(reflection);
  return { asks: { title, words: [message], yes }, says: '' };
}
/** '' once it is deleted, or why it wasn't. */
export async function reflectionDeleted(classId: ClassId, id: string): Promise<string> {
  const done = await deleteReflection(classId, id);
  if (done === 'deleted') return '';
  return done === 'answered' ? REFLECT_LABELS.answeredNoDelete : REFLECT_LABELS.cantDelete;
}
