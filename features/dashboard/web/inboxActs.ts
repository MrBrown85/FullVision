import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import type { GradeAsk } from '../model/inbox.ts';
import type { Ways } from './Dashboard.tsx';

/** What a press in the Inbox does. */
export interface InboxActs {
  readonly ways: Ways;
  /** Spreads a stack open, or with null closes the one that is. */
  readonly open: (assessmentId: AssessmentId | null) => void;
  /** Opens the grader over the page, and brings the keyboard back to where it was pressed. */
  readonly grade: (ask: GradeAsk, from: HTMLElement) => void;
  /** Asks, then returns one pile, or with null every one. */
  readonly giveBack: (assessmentId: AssessmentId | null) => void;
  readonly showRollCall: (assessmentId: AssessmentId) => void;
  readonly markOnPaper: (assessmentId: AssessmentId, studentId: StudentId) => void;
}
