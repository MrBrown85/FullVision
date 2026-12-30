// Before rubrics print, in the web's box and the Mac app's: a grade returned here is on the sheet at once, and the server can
// still refuse it.
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { isUpToDate } from '../../../data-api/reportPrint.ts';
import { hasDraft, isReturnOnItsWay } from '../../../data-api/returns.ts';

/** `students`: whose sheets may print. `returned`: those who read as returned by a Return on its way. Waits for the server's
    answer; with none, `ask` is whether to print all the same. "failed" when the server refused one of `returned`: then nothing
    may print. '' when the teacher said no. */
export async function confirmReturns(
  classId: ClassId,
  assessmentId: AssessmentId,
  { students, returned }: { readonly students: readonly StudentId[]; readonly returned: readonly StudentId[] },
  ask: () => Promise<boolean>,
): Promise<'print' | 'failed' | ''> {
  if (!returned.length && !isReturnOnItsWay(classId, assessmentId, students)) return 'print';
  if (!(await isUpToDate(classId)) && !(await ask())) return '';
  return hasDraft(classId, assessmentId, returned) ? 'failed' : 'print';
}
