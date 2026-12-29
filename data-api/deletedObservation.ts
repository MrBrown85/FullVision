// The observation deleted a moment ago. No read has it, and Undo can still bring it back. It is deleted for good when its
// message goes, when another is deleted, and when the teacher signs out or closes the page.
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, ObservationId, StudentId } from './ids.ts';
import { observationIdNow, studentIdNow } from './ids.ts';
import './layer.ts';
import {
  deleteQuickOb,
  getAllQuickObs,
  getQuickObs,
  getStudentQuickObs,
  saveQuickObs,
  updateObservationRich,
} from '../shared/data-observations.ts';
import { _withdrawnIds } from '../shared/data-withdrawn.ts';

/** One student's copy of a note. */
export interface Copy {
  readonly classId: ClassId;
  readonly studentId: StudentId;
  readonly id: ObservationId;
  /** The phone app's: a note the server keeps as one for several students goes for all of them, as it always has there.
   * The new database keeps one for each, so nothing there asks this. */
  readonly isForAll?: boolean;
}

let waiting: Copy | null = null;

/** The same object until another takes its place, for the message that offers Undo. */
export const readDeletedObservation = (): Copy | null => waiting;

export const isDeleted = (studentId: StudentId, id: ObservationId): boolean =>
  waiting !== null &&
  observationIdNow(waiting.id) === id &&
  (waiting.isForAll || studentIdNow(waiting.studentId) === studentId);

/** The other students of a note the server keeps as one for several. */
const othersOn = (classId: ClassId, studentId: StudentId, id: ObservationId): readonly string[] =>
  listOf(getAllQuickObs(classId))
    .map(fieldsOf)
    .filter(each => each['id'] === id && each['studentId'] !== studentId)
    .map(each => textOf(each['studentId']));

/** For good. A note the server keeps as one for several students stays with the others. */
export function deleteForGood(): void {
  if (!waiting) return;
  const { classId, isForAll } = waiting;
  const [id, studentId] = [observationIdNow(waiting.id), studentIdNow(waiting.studentId)];
  const others = othersOn(classId, studentId, id);
  waiting = null;
  if (isForAll || !others.length) deleteQuickOb(classId, studentId, id);
  else dropCopy(classId, studentId, id, others);
  noteChoice();
}

/** Takes one student off a note the server keeps as one. */
function dropCopy(classId: ClassId, studentId: StudentId, id: ObservationId, others: readonly string[]): void {
  const left = getStudentQuickObs(classId, studentId).filter(each => fieldsOf(each)['id'] !== id);
  saveQuickObs(classId, { ...getQuickObs(classId), [studentId]: left });
  updateObservationRich(id, {}, { enrollmentIds: [...others] }).catch(error => reportError(error));
}

/** Taking one student off a shared note names who stays, and a withdrawn student on it can't be seen from here: they would
 * be taken off too. So in a class with one, a shared note is left alone. */
const mayLoseWithdrawn = ({ classId, studentId, id, isForAll }: Copy): boolean =>
  !isForAll &&
  Object.keys(_withdrawnIds(classId)).length > 0 &&
  othersOn(classId, studentIdNow(studentId), observationIdNow(id)).length > 0;

/** Takes it off every page, with Undo until `deleteForGood`. */
export function deleteObservation(copy: Copy): void {
  if (!may(copy.classId, 'edit') || mayLoseWithdrawn(copy)) return;
  deleteForGood();
  waiting = copy;
  noteChoice();
}

export function undoDelete(): void {
  waiting = null;
  noteChoice();
}
