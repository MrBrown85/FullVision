// Shapes for the grader's work pane and parts (teacher/assign-grader-work.ts, assign-grader-parts.js)
// and the DIBELS grading on the Assignments page (teacher/assign-dibels.ts), written so those files
// pass `tsc --strict`. The data getters (getStudentSubmission, getScores and the rest) are untyped, so
// the files cast what they read to these at the call site. Types only; no running code reads this.

/** One page of a student's work as the grader shows it: a work file that always has its id. */
interface GraderWorkFile extends FvWorkFile {
  id: string;
}

/** What the work pane shows for one student: their own send, or a group's as one answer (assign-grader-work.js _workSubOf). */
interface GraderWorkSub extends FvWorkSubmission {
  files?: GraderWorkFile[];
  /** True on a One per Group piece: the group's work, whoever sent it. */
  group?: boolean;
  /** The group member who sent it. */
  sender?: string | null;
  /** Each member's own send: writing and a kept file are read, and commented on, as the one who sent them. */
  parts?: FvWorkSubmission[];
  noteBy?: string | null;
  /** The student's own send, beside the group's. */
  own?: FvWorkSubmission | null;
}

/** A revision request on one student's piece (assign-revisions.js). */
interface GraderRevision {
  state?: string;
  revision_submission_id?: string | null;
  revision_sent_at?: string | null;
  first_submission_id?: string | null;
  first_returned_at?: string | null;
  revise_by?: string | null;
  id?: string;
  first_grade?: Record<string, any> | null; // any: a grade copy; GsCopy needs a value-nullable GsPart that teacher/assign-revisions.ts _revisionLevelRows reads as a number
  what_to_fix?: string | null;
  revision_note?: string | null;
  criterion_ids?: string[];
}

/** The chips on the grader's top bar: what came in, and a second for lateness. */
interface GraderWorkChip {
  text: string;
  late?: string;
}

/** What a group's row asks the work pane to show in place of the student's own (GraderGroupRows). */
interface GraderWorkFor {
  label: string;
  noPaper?: boolean;
}

/** The work pane's view: what GraderView.fresh() makes, and what the work actions add to it. */
interface GraderWorkView {
  page: number;
  fit: string;
  zoom: number;
  turns: Record<string, number>;
  focus: boolean;
  widths: Record<string, number | null>;
  place: 'beside' | 'over';
  /** The dialog's pictures (teacher/grader-pages.ts). */
  pages?: import('../teacher/grader-pages.ts').GraderPagesState | null;
  version?: string | null;
  setTo?: string | null;
  busy?: boolean;
  msg?: string;
  sid?: string | null;
  canUnsubmit?: boolean;
  /** How many pages are photos, and whether the first is writing (shared/writing-work.ts pages). */
  photoPages?: number;
  hasWriting?: boolean;
}

/** The grader dialog while it is open (pageState._grader, made in assign-grader-dialog.js). Fields only one file sets are left to the index. */
interface GraderState {
  overlay: HTMLElement;
  aid: string;
  /** The member whose rows a split group piece shows (grader-group-rows-act.ts). */
  rowsMember?: string | null;
  studentIds: string[];
  work: GraderWorkView;
  workShell?: boolean;
  menuSid?: string | null;
  revisionMsg?: string | null;
  revisionBusy?: boolean;
  rowOrder: string[] | null;
  /** The pieces that follow in the Inbox's order; null with no queue, and the queue code runs only with one. */
  queue: GraderQueueItem[] | null;
  qi: number;
  queueShow: string;
  caughtUp: boolean;
  show: string;
  source?: string | null;
  statusHtml?: string | null;
  markHtml?: string | null;
  membersHtml?: string | null;
  lineHtml?: string | null;
  workHtml?: string | null;
  workLineHtml?: string | null;
  workToolsHtml?: string | null;
  reflectDrafts: Record<string, string>;
  reflectBusy: string | null;
  reflectMsg: { id: string; text: string } | null;
  reflectHtml?: string | null;
  returnHtml?: string | null;
  showHtml?: string | null;
  revisionHtml?: string | null;
  moreHtml?: string | null;
  pageListeners: AssignPageListener[] | null;
  page: {
    open: AssignPageState['openAssessIds'];
    focus: string | null;
    expanded: AssignPageState['_allExpanded'];
    collapsed: AssignPageState['_collapsedIds'];
    rubricViews: AssignPageState['rubricViewStates'];
  } | null;
  onClose: ((lastSid: string | null) => void) | null;
  rowsNotice?: string;
  rowsMenu?: { row: string; sid: string | null } | null;
}

/** The Assignments page's state with the grader open on it: a student is in focus and the dialog's state is set. */
type GraderPageState = Omit<AssignPageState, 'focusStudentId'> & { focusStudentId: string; _grader: GraderState };

/** The page on screen in the work pane, for a layer drawn over it (Mark Up). */
interface GraderSurface {
  el: HTMLElement;
  img: Element | null;
  cid: string;
  aid: string;
  sid: string;
  fileId: string;
  page: number;
  turn: number;
}

/** A DOM event the grader reads: its target is an element, and a key event has a key. */
interface GraderEvent extends Event {
  target: HTMLElement | null;
  key?: string;
}

/** A pair or group of students on Pair or Group work (groupGradingUnits). */
interface GraderGroup {
  kind: string;
  index: number;
  members: string[];
}

/** One unit the grader steps through: a group with its linked members, a member graded separately ({ sid, separateFrom }), or a student in no group ({ sid }) (groupGradingUnits). */
interface GraderUnit {
  sid?: string;
  group?: GraderGroup;
  members?: string[];
  linked?: string[];
  source?: string;
  separateFrom?: GraderGroup;
}

/** The group a member still graded with their group is shown in (_graderGroupView). */
interface GraderGroupView extends GraderUnit {
  label: string;
  group: GraderGroup;
  members: string[];
  linked: string[];
  source: string;
}

/** One stop the dialog steps through: a group or a student, with who it stands for. */
interface GraderStop {
  focus: string;
  ids: string[];
}

/** The grade the grader shows for a student, in words, with the tone its capsule takes. */
interface GraderGrade {
  text: string;
  tone?: string;
}

/** What an event on the page can have changed: one student's piece ({ aid, sid }) or one piece ({ aid }). */
interface GraderScope {
  aid: string;
  sid?: string;
}

/** A piece the Inbox's queue carries the grader into. */
interface GraderQueueItem {
  aid: string;
  studentIds: string[];
}

/** A piece in the queue with grades waiting to be returned. */
interface GraderWaiting {
  aid: string;
  title: string;
  sids: string[];
}

/** What a student's drafts waiting on a piece come to (askReturn). */
interface GraderReturnItem {
  aid: string;
  sids: string[];
}

/** What Set Everyone To plans (assign-rubric-grading.js _setEveryonePlan). */
interface GraderSetEveryonePlan {
  cells: unknown[];
  students: number;
  scored: number;
  locked: number;
  perStudent: number;
  rubric: boolean;
}

/** What AddWorkFiles.prepare answers: the shrunk pages, or a line saying why not. */
interface GraderAddWorkGot {
  said?: string;
  pages: unknown[];
  writing?: unknown;
}

/** What AddWorkFiles.hand answers. */
interface GraderAddWorkRes {
  result: string;
}

/** What assign-grader-work.js is handed by PageAssignments (configure). */
interface GraderWorkHandover {
  _formWorkDemo: () => boolean;
  _graderGroupView: (cid: string, a: FvAssessment, sid: string) => GraderGroupView | null;
  _graderPanelHtml: () => string;
  _graderToTop: () => void;
  _graderUnits: (cid: string, a: FvAssessment) => GraderUnit[] | null;
  _rowFillOptionsHtml: (cid: string, action: string, aid: string, sid: string) => string;
  _setEveryonePlan: (cid: string, aid: string) => GraderSetEveryonePlan;
  _showFillUndo: (message: string, undo: () => void) => void;
  _unitIds: (unit: GraderUnit) => string[];
  pageState: GraderPageState;
  render: () => void;
  _graderRevisionOf: (cid: string, a: FvAssessment | null, sid: string) => GraderRevision | null;
  _revisionFirstDay: (cid: string, a: FvAssessment, sid: string, r: GraderRevision) => string;
  _revisionFirstSub: (cid: string, a: FvAssessment, sid: string, r: GraderRevision) => GraderWorkSub | null;
  _revisionIn: (r: GraderRevision | null) => r is GraderRevision;
  _revisionWhen: (ts: string | null | undefined) => string;
}

/** What assign-grader-parts.js is handed by PageAssignments (configure). */
interface GraderPartsHandover {
  _countsAsText: (cid: string, a: FvAssessment) => string;
  _dibelsLevelPillsHtml: (cid: string, a: FvAssessment, sid: string) => string;
  _focusGraderPoints: (aid: string) => void;
  _graderHtml: (
    cid: string,
    a: FvAssessment,
    tagObjs: GraderTagObj[],
    students: FvStudent[],
    scores: Record<string, FvScoreEntry[]>,
    oneStudent?: boolean,
  ) => string;
  _graderToTop: () => void;
  _printMarkHtml: (cid: string, aid: string, sid: string) => string;
  _scoreTagObjs: (cid: string, a: FvAssessment) => GraderTagObj[];
  pageState: GraderPageState;
  render: () => void;
  _graderForgetDrawn: () => void;
  _graderGrade: (cid: string, a: FvAssessment, sid: string) => GraderGrade;
  _graderShortLevels: (dialog: HTMLElement) => void;
  _graderShowOn: () => boolean;
  _graderShowWanted: (cid: string, a: FvAssessment) => boolean;
  _graderStops: (cid: string, a: FvAssessment) => GraderStop[];
  _holdsGrades: (cid: string) => boolean;
  _inlineReturnRowHtml: (cid: string, a: FvAssessment, sid: string) => string;
  _inlineWorkHtml: (cid: string, a: FvAssessment, sid: string) => string;
  _nextShownStop: (cid: string, a: FvAssessment, dir: number) => GraderStop | null;
  _refreshGraderReturn: (
    dialog: HTMLElement,
    cid: string,
    a: FvAssessment,
    sid: string,
    view: GraderGroupView | null,
  ) => void;
  _refreshGraderRevision: (dialog: HTMLElement, cid: string, a: FvAssessment, st: FvStudent) => void;
  _refreshGraderShow: (dialog: HTMLElement, cid: string, a: FvAssessment) => boolean;
  _refreshGraderWas: (dialog: HTMLElement, cid: string, a: FvAssessment, sid: string | null) => void;
  _refreshGraderWorkLine: (dialog: HTMLElement, cid: string, a: FvAssessment, sid: string) => void;
  _refreshReportNote: (panel: HTMLElement, cid: string, a: FvAssessment, sid: string) => void;
  _returnDrafts: (cid: string, aid: string, sids: string[]) => boolean;
  _returnsAfterEvent: (scope: GraderScope | null) => void;
  _stopShown: (cid: string, aid: string, stop: GraderStop, show: string) => boolean;
  _workStudent: (cid: string, sid: string | null | undefined) => FvStudent | null;
  closeGrader: () => void;
}

/** What the grader scores in one row: a competency, a rubric criterion, or Overall (scoreKeyInfo). `tag` is set only for a competency. */
interface GraderTagObj {
  id: string;
  label?: string;
  text?: string;
  tag?: FvTag;
}

/** One DIBELS window's four numbers, nothing where not entered (getDibelsScore). */
interface DibelsRow {
  orfWrc?: number | null;
  orfErrors?: number | null;
  mazeCorrect?: number | null;
  mazeIncorrect?: number | null;
}

/** One student's numbers in one DIBELS window and what they work out to (assign-dibels.js _dibelsFigures). */
interface DibelsFigures {
  row: DibelsRow;
  accuracy: number | null;
  adjusted: number | null;
  orfLevel: string | null;
  mazeLevel: string | null;
}

/** How many of each level a class has in one window. */
interface DibelsCounts {
  orf: Record<string, number>;
  maze: Record<string, number>;
}

/** What a card's counts are drawn from for one piece (_cardHas): the numbers the list works out. */
interface AssignCardNums {
  submitted?: number;
  tograde?: number;
  drafts?: number;
  notin?: number;
}

/** What a card's header shows that grading in place leaves as drawn: Missing, To Grade and Grade Submissions. */
interface AssignCardCounts {
  meta: string;
  button: string;
}

/** The level a student has on one row of the competency grid (_tagState). */
interface GraderTagState {
  level: number;
  mod: number;
  mixed: boolean;
}

/** A card's header as the page keeps it: the counts last drawn in it. */
interface AssignCardHead extends HTMLElement {
  _countsHtml?: string;
}

/** What assign-dibels.js is handed by PageAssignments (configure). */
interface DibelsHandover {
  _CHEVRON_ICON: string;
  _MODULE_CHEVRON: string;
  _MODULE_TRASH: string;
  _NOT_SCORED_ICON: string;
  _RUBRIC_ICON: string;
  _WARNING_ICON: string;
  _cardHas: (n: AssignCardNums) => string;
  _cardScoringBadges: (a: FvAssessment) => string;
  _categoryChipTip: (cid: string, categoryId: string) => string;
  _chipTipAttrs: (name: string, text: string) => string;
  _getAssessmentCategoryId: (a: FvAssessment) => string;
  _getCategoryName: (cid: string, categoryId: string) => string;
  _graderHtml: GraderPartsHandover['_graderHtml'];
  _newQuizBtn: (cid: string) => string;
  _scoreTagObjs: (cid: string, a: FvAssessment) => GraderTagObj[];
  pageState: GraderPageState;
  render: () => void;
  renderAssessForm: (cid: string, assess: FvAssessment | null | undefined) => string;
  _cardMoreMenuHtml: (cid: string, a: FvAssessment) => string;
  _drawnReturn: <T extends string | number | undefined>(key: string, html: T) => T;
  _gradeSubmissionsHtml: (cid: string, a: FvAssessment, shownIds: string[], tograde?: number) => string;
  _graderStatusButtons: (aid: string, sid: string, status: string | null, order: string[]) => string;
  _groupRowStudents: (cid: string, a: FvAssessment, students: FvStudent[]) => FvStudent[];
  _holdsGrades: (cid: string) => boolean;
  _inlineGraderHtml: (
    cid: string,
    a: FvAssessment,
    tagObjs: GraderTagObj[],
    st: FvStudent,
    scores: Record<string, FvScoreEntry[]>,
  ) => string;
  _returnChipsHtml: (cid: string, a: FvAssessment, shownIds: string[], drafts?: number) => string;
  _returnDraftsButtonHtml: (cid: string, a: FvAssessment, shownIds: string[]) => string;
}

/** The label and tone DIBELS_LEVELS gives each support level, by level name. */
type DibelsLevelTable = Record<string, { label: string; tone: string }>;

/** The words DIBELS_PERIOD_NAMES gives each benchmark window, by window. */
type DibelsPeriodNames = Record<string, string>;

/** One score entry as the grader reads it: the level and its fine-tune are numbers (FvScoreEntry types `mod` as a string). */
interface GraderScoreEntry extends Omit<FvScoreEntry, 'mod'> {
  mod?: number;
}

/** A DIBELS number box: it names its student, piece and field in its data attributes. */
interface DibelsFieldInput extends HTMLInputElement {
  dataset: DOMStringMap & { sid: string; aid: string; field: string };
}

/** A DIBELS benchmark window: Beginning, Middle or End of Year. */
type DibelsPeriod = 'boy' | 'moy' | 'eoy';
