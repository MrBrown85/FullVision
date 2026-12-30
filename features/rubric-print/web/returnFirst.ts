// Return It, Then Print, as the web's box and the Mac app's both do it.
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { isUpToDate } from '../../../data-api/reportPrint.ts';
import type { DraftsLeftOut } from '../../../data-api/rubricPrints.ts';
import { isLeftOutReturned, returnLeftOut } from '../../../data-api/rubricPrints.ts';

/** Returns them, and waits for the server. With no answer the Return waits, and `ask` is whether to print all the same.
    "failed" when the server refused it: then nothing may print. '' when the teacher said no. */
export async function returnFirst(
  classId: ClassId,
  assessmentId: AssessmentId,
  drafts: DraftsLeftOut,
  ask: () => Promise<boolean>,
): Promise<'print' | 'failed' | ''> {
  if (!returnLeftOut(classId, assessmentId, drafts)) return 'failed';
  if (!(await isUpToDate(classId)) && !(await ask())) return '';
  return isLeftOutReturned(classId, assessmentId, drafts) ? 'print' : 'failed';
}
