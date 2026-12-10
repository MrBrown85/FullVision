// Shapes for the Assignments pieces that PageAssignments hands handles to: teacher/assign-returns.js,
// assign-past.js, assign-form-work.js and assign-rubric-grading.js, written so those files pass
// `tsc --strict`. The data getters are untyped, so the files cast what they read to these at the call
// site. Types only; no running code reads this.

/** A group's row in the grader's list: the group's view, or the group a member is graded separately from (assign-rubric-grading.js _groupRows). */
interface AssignGroupRow {
  view?: GraderGroupView;
  separateFrom?: GraderGroup;
}

/** The bar's four numbers for the whole page (assign-cards.js _returnState). */
interface AssignReturnState {
  holds: boolean;
  total: number;
  pressed: boolean;
}

/** What GraderWork.returnArea says of the row under a grade (shared/grader.js). */
interface AssignReturnArea {
  kind: string;
  returnedAt?: string | null;
  given?: { returnedAt?: string | null } | null;
  revise?: boolean;
  revision?: GraderRevision | null;
  [field: string]: any;
}

/** One stop's piece of the page: an element that remembers what it drew (assign-returns.js _seedReturns, _refreshReturns). */
interface AssignReturnEl extends Omit<HTMLElement, 'dataset' | 'closest'> {
  /** The selector that found the element names each of these, so none is missing. */
  dataset: Record<string, string>;
  closest(selectors: string): HTMLElement | null;
  _drafts?: number;
  _returnsHtml?: string;
}

/** What assign-returns.js is handed by PageAssignments (configure). */
interface AssignReturnsHandover {
  _graderGroupView: GraderWorkHandover['_graderGroupView'];
  _graderSteps: (cid: string, a: FvAssessment) => GraderUnit[] | null;
  _graderToTop: () => void;
  _groupRowFor: (aid: string, sid: string) => AssignGroupRow | null;
  _refreshGraderChrome: () => void;
  _returnState: (cid: string) => AssignReturnState;
  _setHas: (card: HTMLElement, word: string, on: boolean) => void;
  _unitIds: (unit: GraderUnit) => string[];
  pageState: GraderPageState;
  render: () => void;
  stepFocusStudent: (dir: number) => void;
  _graderRevisionReturnHtml: (
    cid: string,
    a: FvAssessment,
    sid: string,
    area: AssignReturnArea,
    buttons: boolean,
  ) => string;
}

/** The page's main element, asked for the pieces assign-returns.js redraws. */
interface AssignReturnRoot extends Omit<HTMLElement, 'querySelectorAll'> {
  querySelectorAll(selectors: string): NodeListOf<AssignReturnEl>;
}
