// Before a class's reports print: the drafts they would leave out, returning those, and whether the class is up to date.
import type { DraftsLeftOut } from '../data-api/reportPrint.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { reportGrades } from './reportGrades.ts';
import { readToReturn, returnGrades } from './returns.ts';
import { sendNow } from './sending.ts';
import { holdsGrades } from './waiting.ts';

export type { DraftsLeftOut } from '../data-api/reportPrint.ts';

/** The drafts these students' reports leave out, on the work this report counts, with those of anyone graded in a group with
 * them. Null in a class that holds no grades, or with none. */
export function draftsLeftOut(
  classId: ClassId,
  report: number,
  studentIds: readonly StudentId[],
): DraftsLeftOut | null {
  if (!holdsGrades(classId)) return null;
  const counted = new Set(reportGrades(classId, report)?.work.map(({ id }) => id));
  const work = layer()
    .work.list(classId)
    .filter(({ id }) => counted.has(id));
  const pieces = work.flatMap(({ id, title }) => {
    const drafts = readToReturn(classId, id, studentIds);
    return drafts ? [{ assessmentId: id, title: title || 'Untitled', students: drafts.students, who: drafts.who }] : [];
  });
  const count = pieces.reduce((sum, { students }) => sum + students.length, 0);
  return count ? { count, pieces } : null;
}

/** Whether none of those is a draft now. A Return is laid on at once, and comes off again if the server refuses it. */
export const areReturned = (classId: ClassId, { pieces }: DraftsLeftOut): boolean =>
  pieces.every(({ assessmentId, students }) => !readToReturn(classId, assessmentId, students));

/** Returns exactly those. False when any is still a draft after it: then nothing may print. */
export function returnDrafts(classId: ClassId, drafts: DraftsLeftOut): boolean {
  for (const { assessmentId, students } of drafts.pieces) returnGrades(classId, assessmentId, students);
  return areReturned(classId, drafts);
}

const LONGEST_CHECK = 15_000;

/** Whether the class is known to be as the server has it now. Offline it never is. */
export async function isUpToDate(classId: ClassId): Promise<boolean> {
  const tooLong = new Promise<false>(resolve => setTimeout(() => resolve(false), LONGEST_CHECK));
  const asked = sendNow(classId).then(
    () => true,
    () => false,
  );
  return Promise.race([asked, tooLong]);
}
