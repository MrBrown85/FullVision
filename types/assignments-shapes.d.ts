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

/** An element found by a selector that names its data attributes, so none of them is missing. */
interface AssignDataEl extends Omit<HTMLElement, 'dataset'> {
  dataset: Record<string, string>;
}

/** An input whose box takes a number as well as text (assign-past.js writes Max Points into it). */
interface AssignNumberField extends Omit<HTMLInputElement, 'value'> {
  value: string | number;
}

/** A rubric held for the form: it always has its criteria, and says when it is a copy from another class. */
interface AssignHeldRubric extends FvRubric {
  criteria: FvCriterion[];
  _heldCopy?: boolean;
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
interface AssignReturnEl extends AssignDataEl, Omit<HTMLElement, 'dataset' | 'closest'> {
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

/** What the Assessment form keeps for the next one when Create and Add Another is pressed (assign-past.js _formKeepForNext). */
interface AssignFormKeep {
  module: string;
  mode: string;
  maxPoints: string;
  weight: string;
  assigned: string;
  due: string;
}

/** One row in Start From a Past Assessment's list: a piece, the class it is in and the line under its name. */
interface AssignPastRow {
  i: number;
  cid: string;
  a: FvAssessment;
  className: string;
  meta: string;
}

/** The Assignments page's own copy of the collaboration panel's setting (AssignCollab). */
interface AssignCollabSetting {
  collaboration: string;
}

/** What assign-past.js is handed by PageAssignments (configure), in two calls: the first is everything but AC, the second is AC. */
interface AssignPastHandover {
  AC: AssignCollabSetting;
  _commitOpenBlank: (resume: () => void) => boolean;
  _formAssessWeight: () => number;
  _formCategoryChosen: () => boolean;
  _formChanges: () => string[];
  _formCompetencyTagged: () => boolean;
  _formMaxPoints: () => number | null;
  _formMaxPointsOk: () => boolean;
  _formModeOf: (a: FvAssessment, cid?: string) => string;
  _formResBusy: () => boolean;
  _markFormStart: () => void;
  _persistPendingFormRubric: (then: () => void) => boolean;
  _refreshCategoryHint: () => void;
  _refreshCountsToward: () => void;
  _refreshDueHint: () => void;
  _saveFormRes: (cid: string, aid: string, res: AssignPageState['_formRes']) => Promise<void>;
  _saveFormWork: (cid: string, aid: string, w: AssignPageState['_formWork']) => void;
  _syncCodes: () => void;
  _syncMaxPointsPicks: () => void;
  _tickExactly: (tagIds: string) => void;
  _useRubricInForm: (rid: string, confirmed?: boolean) => void;
  autoSetDueDate: () => void;
  hideNewForm: () => void;
  onRubricSelect: (rubricId: string) => void;
  pageState: AssignPageState;
  render: () => void;
  renderAssessForm: (cid: string, assess?: FvAssessment | null) => string;
  setScoreMode: (mode: string) => void;
  showNewForm: () => void;
  _getAssessmentCategoryId: (assessment: FvAssessment | null | undefined) => string;
  loadCollabData: (assess: FvAssessment) => void;
  renderCollabPanel: () => void;
}
