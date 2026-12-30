// Before rubrics print, in the web's box and the Mac app's: a grade returned here is on the sheet at once, and the server can
// still refuse it.
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { isUpToDate } from '../../../data-api/reportPrint.ts';
import { hasDraft } from '../../../data-api/returns.ts';

/** `returned`: those whose Return the server has yet to answer for. Waits for the answer; with none, `ask` is whether to
    print all the same. "failed" when the server refused one: then nothing may print. '' when the teacher said no. */
export async function confirmReturns(
  classId: ClassId,
  assessmentId: AssessmentId,
  returned: readonly StudentId[],
  ask: () => Promise<boolean>,
): Promise<'print' | 'failed' | ''> {
  if (!returned.length) return 'print';
  if (!(await isUpToDate(classId)) && !(await ask())) return '';
  return hasDraft(classId, assessmentId, returned) ? 'failed' : 'print';
}
