// Before a class's reports print: the drafts they would leave out, returning those, and whether the class is up to date.
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import './layer.ts';
import { assessmentInYearToDate, readAsOfTerm } from '../shared/calc.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { ensureClassFresh } from '../shared/data-class-bundle.ts';
import { inTime } from '../shared/whole-class.ts';
import { hasDraft, readToReturn, returnGrades } from './returns.ts';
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

/** The drafts these students' reports leave out, on the work this report counts, with those of anyone graded in a group with
 * them. Null in a class that holds no grades, or with none. */
export function draftsLeftOut(
  classId: ClassId,
  report: number,
  studentIds: readonly StudentId[],
): DraftsLeftOut | null {
  if (!holdsGrades(classId)) return null;
  let work: readonly { readonly id: AssessmentId; readonly title: string }[] = [];
  readAsOfTerm(classId, report, () => {
    work = listOf(getAssignedAssessments(classId))
      .map(fieldsOf)
      .filter(piece => assessmentInYearToDate(classId, piece))
      .map(piece => ({ id: toAssessmentId(piece['id']), title: textOf(piece['title']) || 'Untitled' }));
  });
  const pieces = work.flatMap(({ id, title }) => {
    const drafts = readToReturn(classId, id, studentIds);
    return drafts ? [{ assessmentId: id, title, students: drafts.students, who: drafts.who }] : [];
  });
  const count = pieces.reduce((sum, { students }) => sum + students.length, 0);
  return count ? { count, pieces } : null;
}

/** The grades on these students' reports whose Return the server has yet to answer for (door/reportPrint.ts). None: this
    layer takes a Return as done. */
export const readUnconfirmedIn = (
  _classId: ClassId,
  _report: number,
  _studentIds: readonly StudentId[],
): readonly Unconfirmed[] => [];

/** Whether the server has refused any of those since: it is a draft again. */
export const isAnyRefused = (classId: ClassId, returns: readonly Unconfirmed[]): boolean =>
  returns.some(({ assessmentId, students }) => hasDraft(classId, assessmentId, students));

/** Returns exactly those. False when any is still a draft after it: then nothing may print. */
export function returnDrafts(classId: ClassId, { pieces }: DraftsLeftOut): boolean {
  for (const { assessmentId, students } of pieces) returnGrades(classId, assessmentId, students);
  return pieces.every(({ assessmentId, students }) => !readToReturn(classId, assessmentId, students));
}

/** Whether the class is known to be as the server has it now. Offline it never is. */
export const isUpToDate = (classId: ClassId): Promise<boolean> =>
  inTime(Promise.resolve(ensureClassFresh(classId)).then(Boolean));
