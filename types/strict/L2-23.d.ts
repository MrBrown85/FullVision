/* Shapes shared by the teacher/cm-pts-ruler.ts family and the other L2-23 files. */

/** A points-to-proficiency scale as the ruler reads it (the class's saved scale or a draft). */
export type PtsScaleIn = import('./L1-14.js').PtsScale;

/** The marker or handle the teacher picked on the ruler. */
export interface PtsPick {
  kind: string;
  /** The step key, when kind is 'step'. */
  key: string;
  /** The band level, when kind is 'edge'. */
  level: number;
  cid?: string;
}

/** What CmPtsEdit hands CmPtsRuler.render (sync gets only shown, saved and previewing). */
export interface PtsView {
  cid?: string;
  editing?: boolean;
  shown: PtsScaleIn;
  saved: PtsScaleIn;
  pick?: PtsPick | null;
  typed?: string | null;
  error?: string | null;
  previewing?: boolean;
  dirty?: boolean;
  notice?: string;
  preview?: string;
}

/** The marks CmPtsModel.ghosts draws where the saved scale had them. */
export interface PtsPlan {
  ghosts: { key: string; label: string; at: number; low: boolean; ring: boolean; title: string }[];
  tethers: { at: number; width: number; low: boolean }[];
  edges: { level: number; at: number; label: string; title: string }[];
}

/** An element whose lookups give back elements of this same kind (an HTMLElement, not a bare Element), so a looked-up node needs no cast. An HTMLElement is assignable to it. */
export type QEl = {
  querySelector(sel: string): QEl | null;
  querySelectorAll(sel: string): NodeListOf<QEl>;
  closest(sel: string): QEl | null;
} & HTMLElement;

/** An element whose data-* values read as strings: a lookup for an attribute the markup always sets. */
export type DsEl = HTMLElement & { dataset: Record<string, string> };

/** A click whose target can look up the nearest element carrying a data-action. */
export type ClickEv = MouseEvent & { target: { closest(sel: string): DsEl | null } & HTMLElement };

/** A document listener as a method type: a handler typed for a narrower event (a KeyboardEvent) is accepted, as addEventListener itself accepts it. */
export type DocHandler = { h(e: Event): void }['h'];

/** One document listener a page added, kept so destroy() can take it off. */
export interface DocListener {
  type: string;
  handler: DocHandler;
  options?: boolean | AddEventListenerOptions;
}

/* ── teacher/report-issues.ts: an issued report, as the index keeps it and as the server sends it ── */

/** One student's sheets in an issue: the id, name, number of sheets and the HTML. */
export interface RiSheet {
  sid: string;
  name: string;
  sheets: number;
  html: string;
}

/** An issue as the index on this device keeps it (serverId once the server has it). */
export interface RiEntry {
  id: string;
  serverId?: string;
  /** Why the server can never take it ('too large'): not sent again. */
  refused?: string;
  /** Deleted here before the server had it: off the list, and deleted there if it lands. */
  removed?: boolean;
  /** This device no longer has its pages, so there is nothing to send. */
  pagesGone?: boolean;
  cid: string;
  termId: string;
  termLabel: string;
  paper: string;
  issuedAt: string;
  count: number;
  hashes: Record<string, string | undefined>;
}

/** An issue with each student's sheets, as IndexedDB holds it. */
export interface RiRecord extends RiEntry {
  students: RiSheet[];
}

/** A report_issue row from the server (list_report_issues has no students; get_report_issue has). */
export interface RiRow {
  id: string;
  course_id: string;
  term: number;
  term_label?: string | null;
  paper?: string | null;
  issued_at: string;
  student_count?: number;
  hashes?: Record<string, string | undefined> | null;
  students?: { enrollment_id: string; sheets: number; html: string }[] | null;
}

/** What Issue is given: the class, the term, the form and each student's sheets. */
export interface RiIssueOpts {
  cid: string;
  termId: string;
  termLabel?: string;
  paper?: string;
  form?: Record<string, unknown> | null;
  students: { sid: string; name: string; sheets: number; html: string }[];
}

/** What list_report_issues answers: a list of rows. */
export interface RiListRes {
  data?: RiRow[] | null;
  error?: unknown;
}

/** What get_report_issue and create_report_issue answer: one row. */
export interface RiGetRes {
  data?: RiRow | null;
  error?: { code?: string } | null;
  status?: number;
}

/* ── teacher/cm-roster-import.ts: the Class Manager state as this file reads it, and what it is handed ── */

type CmState = import('../../teacher/dash-class-manager.ts').CmState;

/** What an import changed, by count. */
export interface RiCounts {
  added: number;
  renamed: number;
  updated: number;
  withdrawn: number;
}

/** The Done panel: who was added, who was left with a blank, what changed, and (after Undo) who was removed or kept. CmState types this loosely; the code reads it as below. */
export interface RiDone {
  cid: string;
  added: string[];
  blanks: { sid: string; name: string; what: string }[];
  counts: RiCounts;
  undone: { removed: number; kept: string[] } | null;
}

/** CmState with the two fields the Done panel and Show Them keep, as the code uses them. */
export type RiState = Omit<CmState, 'cmImportDone' | 'cmRosterOnly'> & {
  cmImportDone: RiDone | null;
  cmRosterOnly: string[] | null;
};

/** What DashClassManager hands CmRosterImport.configure. */
export interface RiHandover {
  state: CmState;
  _cmGuardians: Record<string, Record<string, unknown>>;
  _cmJoinWords: (list: string[]) => string;
  _cmPlural: (n: number, one: string, many: string) => string;
  _cmRenderAndFocus: (sel: string) => void;
  _cmTabShown: (tab: string, cid: string) => boolean;
  renderClassManager: () => void;
}

/* ── teacher/cm-wizard.ts: the New Class wizard's state as it reads it, and what it is handed ── */

type CmBlockPicker = typeof import('../../teacher/cm-block-picker.ts').CmBlockPicker;
type CmEditActions = typeof import('../../teacher/cm-edit-actions.ts').CmEditActions;

/** A choice in a segmented control: what it saves and what it says. */
export interface CwOption {
  value: string;
  label: string;
}

/** A preset that ticks several courses together (Humanities 8). */
export interface CwPreset {
  id: string;
  name: string;
  grade: number;
  tags: string[];
}

/** CmState with the preset held as its id, which is how the wizard keeps it (CmState types it as the preset object). */
export type CwState = Omit<CmState, 'cwPreset'> & { cwPreset: string | null };

/** What DashClassManager hands CmWizard.configure. */
export interface CwHandover {
  CALC_METHODS: CwOption[];
  CW_PRESETS: CwPreset[];
  GRADING_SYSTEMS: CwOption[];
  _cwCourseRow: CmBlockPicker['wizardCourseRow'];
  _cwSeg: CmBlockPicker['wizardSeg'];
  _cwSetRow: CmBlockPicker['wizardSetRow'];
  blockPickerHtml: CmBlockPicker['blockPickerHtml'];
  readBlockPicker: CmBlockPicker['readBlockPicker'];
  renderClassManager: () => void;
  state: CmState;
  _awaitCanonicalCourse: (localId: string, timeoutMs?: number) => Promise<string | null>;
  _cmCalcMethodDescription: CmEditActions['_cmCalcMethodDescription'];
  _cmDefaultCalcMethod: CmEditActions['_cmDefaultCalcMethod'];
  _cmDefaultGradingScale: CmEditActions['_cmDefaultGradingScale'];
  _cmDefaultGradingSystem: CmEditActions['_cmDefaultGradingSystem'];
  _cmDefaultLevelOrder: CmEditActions['_cmDefaultLevelOrder'];
  _cmGradingSystemDescription: CmEditActions['_cmGradingSystemDescription'];
  _resolvesTrueWithin: (promise: unknown, ms: number) => Promise<boolean>;
}
