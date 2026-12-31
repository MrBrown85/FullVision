// Before a class's reports print: the drafts they would leave out, returning those, and whether the class is up to date.
import type { ClassId, StudentId, AssessmentId } from './ids.ts';
import { layer } from './parts.ts';
import { reportGrades } from './reportGrades.ts';
import { hasDraft, readToReturn, readUnconfirmed, returnGrades } from './returns.ts';
import { isInStep } from './sending.ts';
import { holdsGrades } from './waiting.ts';

export interface DraftsLeftOut {
  readonly count: number;
  readonly pieces: readonly {
    readonly assessmentId: AssessmentId;
    readonly title: string;
    readonly students: readonly StudentId[];
    /** "3 drafts: Avery, Mia and Sam can’t see them yet." */
    readonly who: string;
  }[];
}

/** A piece of work, and those whose Return of it the server has yet to answer for. */
export interface Unconfirmed {
  readonly assessmentId: AssessmentId;
  readonly students: readonly StudentId[];
}

/** The work this report counts. */
function countedWork(classId: ClassId, report: number) {
  const counted = new Set(reportGrades(classId, report)?.work.map(({ id }) => id));
  return layer()
    .work.list(classId)
    .filter(({ id }) => counted.has(id));
}

/** The drafts these students' reports leave out, on the work this report counts, with those of anyone graded in a group with
 * them. Null in a class that holds no grades, or with none. */
export function draftsLeftOut(
  classId: ClassId,
  report: number,
  studentIds: readonly StudentId[],
): DraftsLeftOut | null {
  if (!holdsGrades(classId)) return null;
  const pieces = countedWork(classId, report).flatMap(({ id, title }) => {
    const drafts = readToReturn(classId, id, studentIds);
    return drafts ? [{ assessmentId: id, title: title || 'Untitled', students: drafts.students, who: drafts.who }] : [];
  });
  const count = pieces.reduce((sum, { students }) => sum + students.length, 0);
  return count ? { count, pieces } : null;
}

/** The grades on these students' reports that were returned here and the server has yet to answer for, on the work this
 * report counts. Asked at every press of Print, whoever returned them and when. */
export const readUnconfirmedIn = (
  classId: ClassId,
  report: number,
  studentIds: readonly StudentId[],
): readonly Unconfirmed[] =>
  countedWork(classId, report)
    .map(({ id }) => ({ assessmentId: id, students: readUnconfirmed(classId, id, studentIds) }))
    .filter(({ students }) => students.length > 0);

/** Whether the server has refused any of those since: it is a draft again. */
export const isAnyRefused = (classId: ClassId, returns: readonly Unconfirmed[]): boolean =>
  returns.some(({ assessmentId, students }) => hasDraft(classId, assessmentId, students));

/** Returns exactly those. False when any is still a draft after it: then nothing may print. */
export function returnDrafts(classId: ClassId, { pieces }: DraftsLeftOut): boolean {
  for (const { assessmentId, students } of pieces) returnGrades(classId, assessmentId, students);
  return pieces.every(({ assessmentId, students }) => !readToReturn(classId, assessmentId, students));
}

const LONGEST_CHECK = 15_000;

/** Whether the class is known to be as the server has it now. Offline it never is. */
export async function isUpToDate(classId: ClassId): Promise<boolean> {
  const tooLong = new Promise<false>(resolve => setTimeout(() => resolve(false), LONGEST_CHECK));
  return Promise.race([isInStep(classId), tooLong]);
}
