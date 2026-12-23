// @ts-check
/* What an address of the Assignments page can ask for, and its ?print=: the print box of one assessment, as its
   Print Rubrics or Print Scores button opens it. The new gradebook links here. */
import { RubricPrint } from './rubric-print.ts';

export type AssignLink = Partial<
  Record<'course' | 'student' | 'open' | 'show' | 'new' | 'tags' | 'edit' | 'print', string>
>;

/* Nothing for one that isn't in the class, or a reading benchmark: printLabel is '' for both. */
export function openPrintLink(cid: string, aid: string): void {
  const piece = getAssessments(cid).find((a: FvAssessment) => a.id === aid);
  if (RubricPrint.printLabel(cid, piece)) RubricPrint.open(cid, aid);
}
