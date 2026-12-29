// What the Mac app draws round the pages of Print Reports. The pages, and all that is done on them, are the web's own in a
// web view (web/OnMac.tsx), which answers with this after each change.
import type { StudentId } from '../../../data-api/ids.ts';
import type { FeedbackKey, PartKey } from '../model/partList.ts';
import type { PaperSize } from '../model/sides.ts';
import type { ReportsView } from '../model/zoom.ts';

export interface ReportsChoiceShown {
  readonly id: string;
  readonly name: string;
}

export interface StudentToPrint {
  readonly id: StudentId;
  readonly name: string;
  readonly isPicked: boolean;
  /** "2 sheets", "No comment". '' for one with nothing to say of it. */
  readonly badge: string;
  readonly badgeWhy: string;
  readonly isOver: boolean;
}

export interface OptionShown {
  readonly key: string;
  readonly name: string;
  readonly kind: 'switch' | 'choice' | 'words' | 'long words' | 'day';
  readonly value: string;
  readonly choices: readonly ReportsChoiceShown[];
}

export interface LinesShown {
  readonly name: string;
  readonly now: number;
  readonly least: number;
  readonly most: number;
}

export interface PartShown {
  readonly key: PartKey;
  readonly name: string;
  readonly note: string;
  /** "3 students have none", under the Teacher Comment. */
  readonly without: string;
  /** "Changed for Ava only", '' for none. */
  readonly changedFor: string;
  /** The Letterhead has no switch. */
  readonly canTurn: boolean;
  readonly canMove: boolean;
  /** None for a part that is off. */
  readonly options: readonly OptionShown[];
  readonly lines: LinesShown | null;
  readonly canChoose: boolean;
  /** "Edit Questions", '' for one with no words of its own. */
  readonly editWords: string;
}

export interface PartsShown {
  readonly group: string;
  readonly parts: readonly PartShown[];
}

export interface FeedbackShownOn {
  readonly key: FeedbackKey;
  readonly name: string;
  readonly isOn: boolean;
}

export interface SetupOffered extends ReportsChoiceShown {
  readonly about: string;
}

export interface PanelShown {
  readonly setup: string;
  readonly setups: readonly SetupOffered[];
  readonly isForStudent: boolean;
  /** "Ava", '' in Everyone. */
  readonly studentName: string;
  /** "2 changes for Ava only", '' for none. */
  readonly ownChanges: string;
  readonly on: readonly PartShown[];
  /** "6 parts" */
  readonly onCount: string;
  readonly off: readonly PartsShown[];
  readonly offCount: string;
  readonly feedback: readonly FeedbackShownOn[];
  readonly feedbackCount: string;
}

export interface WorkShownToChoose {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly result: string;
  readonly isMissing: boolean;
  readonly isListed: boolean;
  readonly isHeld: boolean;
}

export interface ChoosingWork {
  /** "24 of 26 listed for the class" */
  readonly listed: string;
  readonly work: readonly WorkShownToChoose[];
}

export interface WarningShown {
  readonly words: string;
  /** "Write Them Now", '' for none, and whom it opens. */
  readonly fix: string;
  readonly first: StudentId | null;
}

export interface PrintBoxShown {
  /** "Science 8 · Block A · Term 1" */
  readonly about: string;
  readonly who: string;
  readonly choices: readonly ReportsChoiceShown[];
  readonly students: readonly StudentId[];
  readonly isFirstName: boolean;
  readonly isCounting: boolean;
  /** "27 students · 1 sheet each · 2-sided, flip on long edge" */
  readonly line: string;
  readonly pages: number;
  /** "Print 54 Pages" */
  readonly print: string;
  readonly warnings: readonly WarningShown[];
}

export interface EmptyPages {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

export interface PrintToldNow {
  readonly key: number;
  readonly words: string;
}

/** Words typed over a printed comment and not saved. `base`: the comment as it was saved then. */
export interface CommentDraft {
  readonly studentId: StudentId;
  readonly words: string;
  readonly base: string;
}

export interface PrintPageState {
  /** The printed copy on screen, '' for the reports as they are now. */
  readonly copyId: string;
  /** By last name. */
  readonly students: readonly StudentToPrint[];
  /** "All Students (27)" */
  readonly picked: string;
  readonly view: ReportsView;
  readonly shown: StudentId | null;
  readonly canBack: boolean;
  readonly canNext: boolean;
  readonly paper: PaperSize;
  /** In place of the pages. Null while there are some. */
  readonly empty: EmptyPages | null;
  /** "1 sheet for Ava · 27 sheets for the class, double-sided" */
  readonly line: string;
  readonly tooLong: string;
  readonly zoom: string;
  readonly zoomName: string;
  readonly zooms: readonly ReportsChoiceShown[];
  readonly zoomOut: string;
  readonly zoomIn: string;
  readonly panel: PanelShown;
  readonly told: PrintToldNow | null;
  /** Said to a screen reader. */
  readonly said: string;
  readonly choosing: ChoosingWork | null;
  /** The form whose words are to go to the teacher's other classes. '' for none. */
  readonly elsewhere: string;
  readonly report: number;
  /** The comments changed on the pages of this report and not saved. */
  readonly drafts: readonly CommentDraft[];
  readonly box: PrintBoxShown | null;
}

/** What the app gives the pages. */
export interface ReportsAsked {
  /** Null is everyone. */
  readonly picks: readonly StudentId[] | null;
  /** Whom the class list's search has found. Null for everyone. */
  readonly found: readonly StudentId[] | null;
  readonly report: number;
  /** The teacher has other classes to use a form's words in. */
  readonly hasOthers: boolean;
}

/** The two as Swift knows them: the app writes the first to the pages, and reads the second from them. */
export const printPage = (_asked: ReportsAsked, state: PrintPageState): PrintPageState => state;
