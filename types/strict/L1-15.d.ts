// Shapes shared by the strict batch L1-15 files. Types only.

/** The recording open in the grader (made in teacher/grader-audio-play.ts `open`); `player` is set right after. */
export interface OpenRecording {
  key: string;
  cid: string;
  aid: string;
  sid: string;
  a: unknown;
  st: unknown;
  rec: unknown;
  parts: RecPart[];
  fullParts: RecPart[];
  members: unknown;
  segs: unknown;
  total: number;
  urls: Record<string, unknown>;
  releases: unknown[];
  comments: unknown[];
  crits: unknown;
  loop: { a: number | null; b: number | null };
  resumed: number | null;
  shown: Record<string, unknown>;
  player?: AudioPlayerApi;
}

/** A row of cells; `line` (not enumerable) is its place in the file, 1 for the first. */
export type RosterCells = string[] & { line?: number };

/** A student read from a roster file (cm-roster-file.js); `line` is not enumerable. */
export interface RosterRow {
  firstName?: string;
  lastName?: string;
  preferred?: string;
  pronouns?: string;
  studentNumber?: string;
  dateOfBirth?: string;
  email?: string;
  designations?: string[];
  parentEmails: string[];
  line?: number;
  [field: string]: string | string[] | number | undefined;
}

/** The file as columns: headers, body rows, the field each column fills and how it was chosen. */
export interface RosterTable {
  headers: string[];
  body: RosterCells[];
  map: string[];
  how: string[];
  suggest: string[];
  dateOrder: string[];
  myEd: boolean;
}

/** A cell that needs a look. */
export type RosterProblem =
  | { kind: 'date'; line: number; field: string; value: string; p: RosterRow }
  | { kind: 'number'; line: number; field: string; value: string; other: RosterRow; p: RosterRow }
  | { kind: 'email' | 'code'; line: number; value: string; p: RosterRow };

/** What the teacher typed for a row, by the row's line then the field. */
export type RosterFixes = Record<string, Record<string, string>>;

/** A row with no name, left out. */
export interface RosterUnnamed {
  line: number;
  cells: string[];
}

/** A score kept with a withdrawn student (the device's copy). */
export interface WithdrawnScore {
  assessmentId: string;
  tagId: string;
  date?: string;
  score?: number | string | null;
  outOf?: number;
  mod?: unknown;
  comment?: string;
}

/** An observation kept with a withdrawn student. */
export interface WithdrawnObs {
  date?: string;
  created?: string;
  sentiment?: string;
  text?: string;
}

/** One entry of the withdrawn list (shared/data-withdrawn.ts). */
export interface WithdrawnEntry {
  student: FvStudent;
  withdrawnAt?: string;
  records?: { scores?: WithdrawnScore[]; observations?: WithdrawnObs[]; statuses?: Record<string, string> };
}

/** A row the server's get_withdrawn_student_records sends back. */
export interface WithdrawnServerRow {
  date?: string | null;
  assessment?: string | null;
  competency?: string | null;
  criterion?: string | null;
  score_mode?: string | null;
  max_points?: number | null;
  out_of?: number | null;
  value: number;
  modifier?: string | null;
  status?: string | null;
  comment?: string | null;
  sentiment?: string | null;
  body?: string | null;
}

/** What the server sends back for a withdrawn student. */
export interface WithdrawnServerRecords {
  scores?: WithdrawnServerRow[];
  tag_scores?: WithdrawnServerRow[];
  rubric_scores?: WithdrawnServerRow[];
  observations?: WithdrawnServerRow[];
}

/** The grader row a bank sits on (teacher/crit-bank.ts): a criterion's comment ('crit') or the Overall Comment ('overall'). */
export interface BankCtx {
  kind: string;
  cid: string;
  aid: string;
  sid: string;
  critId?: string;
  first: string;
  group?: boolean;
}

/** One comment kept in the bank, at a level (0 for the Overall Comment). */
export interface BankEntry {
  level: number;
  text: string;
  n?: number;
}

/** A chip: an entry with how often it was used. */
export interface BankChip extends BankEntry {
  n: number;
}

/** What the bank holds for a row now. */
export interface BankHeld {
  rubric: FvRubric | null;
  crit: FvCriterion | null;
  list: BankEntry[];
}

/** What the row shows now. */
export interface BankView {
  b: BankHeld;
  level: number;
  part: string;
  chips: BankEntry[];
  add: boolean;
  kept: boolean;
  show: boolean;
}

/** What the page lends the bank (CritComment.configure forwards it). */
export interface BankDeps {
  course: () => string | null;
  groupRow: (aid: string, sid: string) => { view?: unknown } | null;
  criterion: (aid: string, critId: string | undefined) => FvCriterion | null;
  level: (cid: string, sid: string, aid: string, crit: FvCriterion | null) => number;
}

/** What the editor lends one bank: write and save the text, save, and take the focus. */
export interface BankHostFns {
  set: (text: string) => void;
  save: () => void;
  focus: () => void;
}

/** An event the bank hears: a click, a hover, a focus change or a key. */
export type BankEv = Event & {
  target: HTMLElement;
  relatedTarget?: HTMLElement | null;
  /** Only a mouse event carries a place; the code checks before it reads one. */
  clientX: number;
  clientY: number;
};

/** An element the bank listens on. */
export interface BankHost {
  addEventListener(type: string, fn: (e: BankEv) => void): void;
}

/** The bank's parts a view needs (the row is drawn before the editor wires it). */
export interface BankViewInst {
  ctx: BankCtx;
  input: { value: string };
  items?: string[];
  uses: Record<string, number>;
  open: boolean;
  kept: boolean;
}

/** One bank on one text box. */
export interface BankInst extends BankViewInst {
  input: HTMLInputElement | HTMLTextAreaElement;
  box: HTMLElement;
  host: HTMLElement;
  host_: BankHostFns;
  label: HTMLElement;
  chips: HTMLElement;
  panel: HTMLElement;
  placeholder: string;
  items: string[];
  hi: number;
  chipsDrawn?: string;
  panelDrawn?: string;
  hover?: { chip: HTMLElement; r: { left: number; right: number; top: number; bottom: number } } | null;
}

/** Drafts a print would leave out (teacher/drafts-before-print.ts find). */
export interface DraftsFound {
  cid: string;
  total: number;
  pieces: { aid: string; title: string; sids: string[] }[];
}

/** The dialog the drafts question is asked over. */
export interface DraftsOwner {
  el: HTMLElement | null;
  still?: () => boolean;
}

/** What the question says for a kind of print. */
export interface DraftsWords {
  why: string;
  give: string;
  without: string;
}

/** A form box the Factor field reads and writes: the stepper's input, or any element before it is known to be one. */
export type FactorBox = HTMLElement & { value?: string };

/** What assessmentCategoryShare says about this assessment's part of its category. */
export type FactorShare =
  | { kind: 'uncategorized' }
  | { kind: 'zero'; category?: string | null }
  | {
      kind: string;
      category?: string | null;
      share: number;
      parts: { self?: boolean; title?: string; share: number }[];
    };

/** One cell a use of the student menu changed: the status it had and the one it was given (null for none). */
export interface GsmChange {
  aid: string;
  was: string | null;
  now: string | null;
}

/** An entry of the gradebook's undo stack, as far as the student menu reads it. */
export interface GsmStackItem {
  cid: string;
  sid?: string;
  back?: () => void;
  still?: () => boolean;
}

/** One use of the student menu on a row: what it changed, and how to put it back. */
export interface GsmUse extends GsmStackItem {
  sid: string;
  changes: GsmChange[];
  /** A use with `statuses` is read as a bulk one by page-gradebook.js, so it is here, empty. */
  statuses?: unknown[];
}

/** A use made now: it can say whether it still stands and take itself back. */
export interface GsmMarked extends GsmUse {
  statuses: unknown[];
  still: () => boolean;
  back: () => void;
}

/** What page-gradebook.js lends the menu (`h`). */
export interface GsmPieces {
  cid: string;
  item(ctx: string, icon: string, label: string, cls?: string, title?: string, after?: string): string;
  place(menu: HTMLElement, x: number, y: number): void;
  wire(menu: HTMLElement, invoker: HTMLElement): void;
  dismiss(restoreFocus?: boolean): void;
  undoStack: GsmStackItem[];
  only: string[];
  showOnly(sid?: string | null): void;
  redraw(cid: string): void;
}

/** A line of a list in the menu: how many cells it changes and its markup. */
export interface GsmLine {
  n: number;
  html: string;
}
