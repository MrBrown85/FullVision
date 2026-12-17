// Shapes shared by the grader's group-rows files (teacher/grader-group-rows*.js), written so they pass `tsc --strict`.
// Types only; no running code reads this.

/** A piece's split: row ids Graded Individually, and the rows each member is apart on (shared/data-group-rows.js). */
export interface GrSplit {
  unknown?: boolean;
  each: Record<string, boolean>;
  apart: Record<string, Record<string, boolean>>;
}

/** One column of a member's line (GraderRowKinds.cols). */
export interface GrCol {
  k: number;
  head: string;
  word: string;
  tone: number;
  steps: boolean;
  sub?: string;
}

/** What a member holds on a row, as a column (GraderRowKinds.now). */
export interface GrNow {
  k: number;
  mod: number;
}

/** What one member's line is drawn for (GraderGroupRows.lineHtml). */
export interface GrLineOpts {
  label?: string;
  chosen?: boolean;
  apart?: boolean;
  menu?: boolean;
}

/** A rubric criterion as the group rows read it. */
export interface GrCrit {
  id: string;
  name?: string;
  checks?: import('../../shared/rubric-checks.js').RubricCheck[] | null;
}

/** One line of Work On and Went Beyond boxes (GraderRowNotes._singleHtml). */
export interface GrPerson {
  sid: string;
  st: FvStudent | null;
  name: string;
  hint: string;
}

/** What the work pane shows in place of the student's own, when the grader is on a split piece (GraderGroupRows.workView). */
export interface GrWorkView {
  st: FvStudent | null;
  view: GraderWorkFor | GraderGroupView | null;
}

/** The work pane's view as the tool bar reads it: the view plus what the work pane adds (teacher/grader-tools.js). */
export type GrToolsWork = GraderWorkView & { photoPages?: number; hasWriting?: boolean };

/** One page of a student's work as the tool bar draws it: its id and its size in pixels (teacher/grader-tools.js sheetHtml). */
export interface GrSheetFile {
  id: string;
  width?: number;
  height?: number;
}

/** A link on a submission (teacher/grader-tools.js linksHtml). */
export interface GrSubLink {
  url?: string;
  title?: string;
  host?: string;
}

/** One open Copy Grading Setup dialog (teacher/grading-setup-copy-dialog.js). */
export interface GscDialogState {
  cid: string;
  mode: string;
  only: string | null;
  from: string;
  targets: { sameCourse: AcRow[]; other: AcRow[] };
  all: AcRow[];
}

/** One row the dialog draws (teacher/grading-setup-copy-dialog.js row). */
export interface GscRowOpts {
  name: string;
  desc?: string;
  pic?: string;
  on?: boolean;
  off?: boolean;
  attr: string;
}

/** A key event whose target is an element. */
export type GscKeyEv = KeyboardEvent & { target: HTMLElement };

/** A click whose target is an element. */
export type GscMouseEv = PointerEvent & { target: HTMLElement };

/** A draft question (teacher/question-cards.js). */
export interface QcDraft {
  k?: string;
  kind: string;
  prompt?: string;
  subtitle?: string | null;
  required?: boolean;
  choices: string[];
  multiple?: boolean;
  other?: boolean;
  dropdown?: boolean;
  shuffle?: boolean;
  long?: boolean;
  levels?: number | string;
  low?: string;
  high?: string;
  statements: string[];
  columns: string[];
}

/** One item of a card's ⋯ menu: null is a line; { sub } a small label; the rest an item (QcOpts.more). */
export interface QcMore {
  sub?: string;
  label?: string;
  action?: string;
  data?: Record<string, unknown>;
  off?: boolean;
  danger?: boolean;
}

/** What a builder passes to change the cards (teacher/question-cards.js _o). */
export interface QcOpts {
  actions?: Record<string, string>;
  kinds?: { kind: string; label: string }[];
  max?: Record<string, number>;
  arrows?: boolean;
  more?: ((d: QcDraft, i: number) => (QcMore | null)[]) | null;
}
