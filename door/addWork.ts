// Work a teacher adds for many students at once: who it can be added for, what each has in, and whose name a file has.
// Nothing here saves or sends: sendWork.ts does.
import type { FileMatch, Receiver, WorkIn, WorkInState } from '../data-api/addWorkParts.ts';
import { dayOf, matchAmong } from '../data-api/addWorkParts.ts';
import { kept, noteChoice } from './changes.ts';
import { groupsAmong } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { sendNow } from './sending.ts';
import { readStudents } from './students.ts';
import { pagesIn } from './whatCame.ts';

export { compareFileNames, plainName } from '../data-api/addWorkParts.ts';
export type { FileMatch, Receiver, WorkIn, WorkInState } from '../data-api/addWorkParts.ts';

/** The most pages one piece of work can have. */
export { MOST_PAGES } from '../layer/handins.ts';

/** Work sent back for revision isn't in: what is added then is the student's next try. */
export function readWorkIn(classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): WorkIn | null {
  const { handins, files } = layer();
  const sent = handins.latest(classId, { student: studentId, work: assessmentId });
  if (!sent) return null;
  const pages = pagesIn(sent);
  const isSettled = sent.at !== null && !sent.files.some(({ id }) => files.isLeft(id));
  return {
    isOnPaper: sent.onPaper,
    photos: pages.length,
    ownPhotos: pages.filter(({ isByStudent }) => isByStudent).length,
    links: 0, // no class has a place for a teacher's links yet
    day: dayOf(sent.at ?? ''),
    seen: isSettled ? JSON.stringify([sent.id, pages.map(({ id }) => id)]) : '',
  };
}

/** By last name. A student graded with a pair or a group is left out. Null for an assessment that takes no work here: a
 * draft, a reading benchmark, or one that isn't in the class. */
export const readReceivers = kept((classId: ClassId, assessmentId: AssessmentId): readonly Receiver[] | null => {
  const work = layer().work.read(classId, assessmentId);
  if (!work || work.isDraft || work.scoring === 'reading') return null;
  const students = readStudents(classId, 'lastName');
  const ids = students.map(({ id }) => id);
  const together = new Set(groupsAmong(classId, assessmentId, ids)?.flatMap(({ graded }) => graded));
  return students
    .filter(({ id }) => !together.has(id))
    .map(({ id, name, shortName }) => ({
      studentId: id,
      name,
      shortName,
      work: readWorkIn(classId, id, assessmentId),
    }));
});

/** How the last look at each class went. What a class has in comes with it and is kept on the device, but another device,
    or a student, may have put more in since. */
const looks = new Map<ClassId, WorkInState>();

/** Whether it is the server's: only `here` may say a student has nothing in. */
export function readWorkInState(classId: ClassId): WorkInState {
  // A class the server doesn't have yet can have no work there.
  const isNew = layer()
    .classes.read()
    .some(({ id, madeAt }) => id === classId && !madeAt);
  return isNew ? 'here' : (looks.get(classId) ?? 'coming');
}

/** Asks the server for it. The teacher's other classes come from this device meanwhile, for a pile with two in it. */
export async function lookForWorkIn(classId: ClassId): Promise<void> {
  const wasHere = looks.get(classId) === 'here';
  looks.set(classId, wasHere ? 'here' : 'coming');
  noteChoice();
  const { classes, changes } = layer();
  await Promise.all(classes.read().map(({ id }) => changes.open(id)));
  const isAnswered = await sendNow(classId).then(
    () => true,
    () => false,
  );
  looks.set(classId, wasHere || isAnswered ? 'here' : 'failed');
  noteChoice();
}

export const matchFileName = (classIds: readonly ClassId[], fileName: string): FileMatch =>
  matchAmong(
    fileName,
    classIds.flatMap(id => layer().students.list(id)),
  );
