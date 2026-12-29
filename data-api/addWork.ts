// Work a teacher adds for many students at once: who it can be added for, what each has in, and whose name a file
// has. Nothing here saves or sends: sendWork.ts does, with the pages workPages.ts makes.
import type { FileMatch, Receiver, WorkIn, WorkInState } from './addWorkParts.ts';
import { dayOf, matchAmong } from './addWorkParts.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, handBack, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { isDibelsScored } from '../shared/constants.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { getStudents } from '../shared/data-roster.ts';
import { groupGradingUnits } from '../shared/data-scoring.ts';
import {
  _workOnServer,
  _workRead,
  _workUploads,
  getStudentSubmission,
  refreshStudentWork,
  STUDENT_WORK_MAX_PAGES,
} from '../shared/data-student-work.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { pieceOf } from './piece.ts';
import { readStudents } from './students.ts';

export { compareFileNames, plainName } from './addWorkParts.ts';
export type { FileMatch, Receiver, WorkIn, WorkInState } from './addWorkParts.ts';

/** The most pages one piece of work can have. */
export const MOST_PAGES = STUDENT_WORK_MAX_PAGES;

const isGoingUp = (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): boolean =>
  Object.values(_workUploads()).some(
    ({ cid, sid, aid }) => cid === classId && sid === studentId && aid === assessmentId,
  );

export function readWorkIn(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): WorkIn | null {
  const sent: unknown = getStudentSubmission(classId, studentId, assessmentId);
  if (!sent) return null;
  const work = fieldsOf(sent);
  const [id, files, links] = [textOf(work['id']), listOf(work['files']).map(fieldsOf), listOf(work['links'])];
  const isSettled = inDemoMode() || (_isUuid(id) && !isGoingUp(classId, studentId, assessmentId));
  return {
    isOnPaper: Boolean(work['on_paper']),
    photos: files.length,
    ownPhotos: files.filter(file => file['added_by'] !== 'teacher').length,
    links: links.length,
    day: dayOf(textOf(work['sent_at'] || work['created_at'])),
    seen: isSettled ? JSON.stringify([id, work['version'], files.map(file => file['id']), links.length]) : '',
  };
}

/** By last name. A student graded with a pair or a group is left out. Null for an assessment that takes no work here: a
 * draft, a reading benchmark, or one that isn't in the class. */
export const readReceivers = kept((classId: ClassId, assessmentId: AssessmentId): readonly Receiver[] | null => {
  const piece = pieceOf(classId, assessmentId);
  if (!piece || isDibelsScored(piece)) return null;
  const students = readStudents(classId, 'lastName');
  const units = groupGradingUnits(
    classId,
    handBack(piece),
    students.map(({ id }) => id),
  );
  const together = new Set<string>(units?.flatMap(unit => unit.linked ?? []));
  return students
    .filter(({ id }) => !together.has(id))
    .map(({ id, name, shortName }) => ({
      studentId: id,
      name,
      shortName,
      work: readWorkIn(classId, id, assessmentId),
    }));
});

export function readWorkInState(classId: ClassId): WorkInState {
  // A class the server doesn't have yet can have no work there.
  if (inDemoMode() || !_isUuid(classId)) return 'here';
  if (!_workOnServer(classId)) return 'failed';
  const read = _workRead[classId];
  // Not asked for yet: the page asks as it opens.
  if (!read) return 'coming';
  const { at, running } = fieldsOf(read);
  if (at) return 'here';
  return running ? 'coming' : 'failed';
}

/** Asks the server for it, and joins a read already on its way. */
export async function lookForWorkIn(classId: ClassId): Promise<void> {
  const read = refreshStudentWork(classId);
  noteChoice();
  await read;
  noteChoice();
}

export const matchFileName = (classIds: readonly ClassId[], fileName: string): FileMatch =>
  matchAmong(
    fileName,
    classIds.flatMap(id => listOf(getStudents(id))),
  );
