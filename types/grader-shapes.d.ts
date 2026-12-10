// Shapes for the grader's work pane and parts (teacher/assign-grader-work.js, assign-grader-parts.js)
// and the DIBELS grading on the Assignments page (teacher/assign-dibels.js), written so those files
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
  [field: string]: any;
}

/** The chips on the grader's top bar: what came in, and a second for lateness. */
interface GraderWorkChip {
  text: string;
  late?: string;
}

/** What a group's row asks the work pane to show in place of the student's own (GraderGroupRows). */
interface GraderWorkFor {
  label?: string;
  noPaper?: boolean;
  [field: string]: any;
}

/** A picture of one page, fetched once and let go when the page is no longer shown. */
interface GraderWorkPic {
  url: string | null;
  release: (() => void) | null;
  loaded?: boolean;
}

/** The work pane's view: what GraderView.fresh() makes, and what the work actions add to it. */
interface GraderWorkView {
  page: number;
  fit: string;
  zoom: number;
  turns: Record<string, number>;
  focus: boolean;
  widths: unknown;
  place: unknown;
  pics: Record<string, GraderWorkPic>;
  version?: string | null;
  setTo?: string | null;
  busy?: boolean;
  msg?: string;
  sid?: string | null;
  canUnsubmit?: boolean;
}

/** The grader dialog while it is open (pageState._grader, made in assign-grader-dialog.js). Fields only one file sets are left to the index. */
interface GraderState {
  overlay: HTMLElement;
  aid: string;
  studentIds: string[];
  work: GraderWorkView;
  workShell?: boolean;
  menuSid: string | null;
  revisionMsg: string | null;
  revisionBusy?: boolean;
  rowOrder: string[] | null;
  workHtml?: string | null;
  workLineHtml?: string | null;
  workToolsHtml?: string | null;
  [field: string]: any;
}

/** The Assignments page's state with the grader open on it. */
type GraderPageState = AssignPageState & { _grader: GraderState };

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

/** One unit the grader steps through: a student, or a group with its linked members (groupGradingUnits). */
interface GraderUnit {
  sid: string;
  linked?: string[];
  group?: unknown;
  [field: string]: any;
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
  _graderGroupView: (cid: string, a: FvAssessment, sid: string) => (GraderUnit & { label: string }) | null;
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
