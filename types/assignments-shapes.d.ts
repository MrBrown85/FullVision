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
  /** The students left out of the piece. */
  excluded?: Set<string>;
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

/** The Student Work card's choices as the form holds them (assign-form-rec.js seeds them, assign-form-card.js changes them). */
interface AssignFormWorkState {
  students_send: string;
  after_due: string;
  accept_until: string | null;
  group_work: string;
  students_see_markup: boolean;
  _collabWas: string | null;
  _dueWas: string;
  [field: string]: unknown;
}

/** One handout or link in the form's Handouts and Links field: a saved one (marked removed when taken out) or one added since the form opened. */
interface AssignFormResItem {
  key: string;
  saved: boolean;
  removed: boolean;
  kind: string;
  title: string;
  id?: string;
  url?: string;
  host?: string;
  named?: string;
  status?: string;
  pageCount?: number;
  pages?: unknown[];
  original?: File;
  bytes?: number;
  blob?: Blob;
  [field: string]: unknown;
}

/** What HandoutFiles.prepare answers for the files picked: the ones kept as they are, and the PDFs still to read. */
interface AssignHandoutOut {
  ready: { kind: string; title: string; bytes: number; blob: Blob }[];
  pdfs: File[];
}

/** The Handouts and Links field as the form holds it (assign-form-work.js _formResFor). */
interface AssignFormRes {
  cid: string;
  aid: string | null;
  items: AssignFormResItem[];
  linkOpen: boolean;
  busy: boolean;
  msg: string;
  next: number;
  /** The item (or 'link', the link row) just added, which comes in once. */
  fresh: string;
}

/** What the form remembers of itself when it opens, to tell what changed. */
interface AssignFormStart {
  res?: string;
  [field: string]: unknown;
}

/** The page's state as assign-form-work.js reads it: the card's choices, the field and the form's start are typed. */
type AssignFormWorkPageState = Omit<AssignPageState, '_formWork' | '_formRes' | '_formStart'> & {
  _formWork: AssignFormWorkState | null;
  _formRes: AssignFormRes | null;
  _formStart: AssignFormStart | null;
};

/** One choice on a segmented row of the Student Work card. */
interface AssignWorkChoice {
  value: string;
  label: string;
}

/** Where a press on the After Due row goes (the Quiz card asks the same question through its own). */
interface AssignAfterDueTo {
  field: string;
  action: string;
  change: string;
  dateId: string;
  noTerm?: boolean;
  keepLabel?: string;
}

/** What assign-form-work.js is handed by PageAssignments (configure), in two calls: AC alone, then the rest. */
interface AssignFormWorkHandover {
  AC: AssignCollabSetting;
  pageState: AssignFormWorkPageState;
  _studentPageOn: (cid: string) => boolean;
  _weekAfter: (day: string) => string;
}
