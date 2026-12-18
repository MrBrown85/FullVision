// Shapes for the strict-typing batch 22: teacher-mobile/sweep.ts, split-scan.js, add-work.js,
// teacher/add-work-tray.ts, gradebook-chrome.js, dash-student-cards.js, grader-view.js,
// s/assignments.ts, s/reflect.ts and shared/obs-card.ts.

/** A sentence starter as MObserve.quickStarters hands it out (a bank row plus its key). */
interface SweepStarter {
  key: string;
  text: string;
  sentiment: string | null;
  context?: string | null;
  dims?: string[];
}

/** What the sweep would save for the student on screen. */
interface SweepDraft {
  text: string;
  sentiment: string | null;
  context: string | null;
  dims: string[];
}

/** Options for MSweep.refresh. */
interface SweepRefreshOpts {
  scroll?: boolean;
  focusText?: boolean;
}

/** Options for MSweep.render. */
interface SweepRenderOpts {
  keep?: boolean;
}

/** A set of student ids, true for each member. */
type SweepIdMap = Record<string, boolean>;

/* ── Split a Scan on the phone (teacher-mobile/split-scan.ts) ── */

/** What MSplitScan.configure takes: each one a function or null. */
interface SscConfig {
  onClass: ((cid: string) => void) | null;
  onClose: (() => void) | null;
  nameFirst: ((m: AwsModel, list: FvStudent[]) => void) | null;
  read: ((file: File, opts: AwsReadOpts) => Promise<AwsReadReply>) | null;
}

/** A picture held for a piece's first page. failed names the page a crop could not be made from. */
interface SscCrop {
  page: AwsPage | null;
  url: string;
  failed?: AwsPage;
}

/** One student's row in the check step (teacher/add-work-stage.ts, as the phone reads it). */
interface SscRow {
  sid: string;
  pieces: { id: string; from?: string; pages: unknown[] }[];
  choice?: string | null;
  note?: string;
}

/** The staging model the phone's check step draws and runs. */
interface SscStage {
  rows(): SscRow[];
  row(sid: string): SscRow | null | undefined;
  choices(sid: string): string[];
  choose(sid: string, choice: string): boolean;
  counts(): { ready: number };
  buttonLabel(): string;
}

/** The progress of Add Work: busy while writing, stopped when it could not go on. */
interface SscRun {
  busy: boolean;
  line?: string;
  said: string;
  stopped: unknown;
}

/** The open screen's state. m, file and stage are null before the scan is read; the code asks for them only after. */
interface SscState {
  cid: string;
  aid: string;
  phase: 'pick' | 'reading' | 'split' | 'check' | 'done';
  file: File | null;
  said: string;
  read: number;
  total: number;
  step: string;
  m: AwsModel;
  list: FvStudent[];
  byId: Record<string, FvStudent>;
  thumbs: Record<string, AwsHeld>;
  crops: Record<string, SscCrop>;
  turning: Record<string, boolean>;
  choices: Record<string, string>;
  stage: SscStage | null;
  firsts: Record<string, number>;
  run: SscRun | null;
  added: number;
  note: string;
  asking: boolean;
  root: HTMLElement;
  switching?: boolean;
  cropping?: boolean;
  drawnPhase?: string;
}

/** One assessment the phone's Split a Scan offers: the piece of work and how many students have nothing in (MSplitScanModel.assessments). */
interface SscOffered {
  a: FvAssessment;
  notIn: number;
}

/* ── Add Work on the phone (teacher-mobile/add-work.ts) ── */

/** What addStudentWorkPages and replaceStudentWorkPages answer: a result word, with the room left or the work already in. */
interface AddWorkReply {
  result: string;
  room: number;
  submission: ReturnType<typeof import('../shared/data-student-work.ts').getStudentSubmission>;
}

/** What PhotoShrink.prepare answers for one file, as Add Work reads it. */
interface AddWorkShrunk {
  ok?: boolean;
  pages: { thumb: Blob }[];
  reason?: string;
  locked?: boolean;
  kind?: string;
}

/** What the round shutter may be told. */
interface AddWorkShutterOpts {
  label?: string;
  busy?: boolean;
  accept?: string;
  multiple?: boolean;
}

/** What MAddWork.configure takes: a test's own shrink, and the grader hook. */
interface AddWorkConfig {
  prepare?: (file: File, opts?: unknown) => Promise<AddWorkShrunk>;
  onGrade?: (cid: string, aid: string, sid: string) => void;
}

/** What opening Add Work may be told. */
interface AddWorkOpenOpts {
  then?: string;
}

/* ── Waiting for a Student tray (teacher/add-work-tray.ts) ── */

/** A page of a held file: the shrunk page, and its thumbnail the screen draws. */
interface AwtPage {
  blob?: Blob;
  thumb?: Blob;
  name?: string;
}

/** How a file name read against the class: one student, close, many, or none. The fields not named for a kind are empty. */
interface AwtMatch {
  kind: string;
  why: string;
  sid: string;
  sids: string[];
  word: string;
  count: number;
}

/** A file waiting in the tray, or one refused with a line saying why. */
interface AwtItem {
  id: string;
  from: string;
  pages: AwtPage[];
  url: string;
  match: AwtMatch | null;
  note?: string;
  picking?: boolean;
  query?: string;
  refused: boolean;
  said: string;
  say?: string;
  byName?: boolean;
  noAuto?: boolean;
  forCid?: string;
  forAid?: string;
}

/** A piece handed to the page to place. */
interface AwtGiven {
  sid?: string;
  from?: string;
  pages: AwtPage[];
  url?: string;
  byName?: boolean;
  scan?: boolean;
  forCid?: string;
  forAid?: string;
}

/** What placing one piece answers. */
type AwtPlaced =
  { ok?: true; reason?: undefined; piece: { id: string } } | { ok: false; reason?: string; piece?: undefined };

/** What the page says about two classes (B6). */
interface AwtMore {
  list?: FvStudent[];
  label?: (sid: string) => string;
  had?: (sid: string) => boolean;
  noListOrder?: boolean;
  cids?: string[];
}

/** What the class page hands the tray (AddWorkTray.create). */
interface AwtHost {
  cid: string;
  aid: string;
  alive(): boolean;
  busy(): boolean;
  roster(): unknown[];
  rows(): string[];
  full(sid: string): string;
  first(sid: string): string;
  name(sid: string): string;
  place(pieces: AwtGiven[]): AwtPlaced[];
  draw(opts?: AwcDrawOpts): void;
  layout(): string;
  classes?(): string[];
  split?(): AwtMore | null;
}

/** An entry of a dropped folder, as webkitGetAsEntry gives it. */
interface AwtEntry {
  name?: string;
  isFile?: boolean;
  isDirectory?: boolean;
  file?(ok: (f: File) => void, fail: () => void): void;
  createReader?(): { readEntries(ok: (list: AwtEntry[]) => void, fail: () => void): void };
}

/** What the tray reads of a drop. */
interface AwtDrop {
  items?: ArrayLike<{ kind?: string; webkitGetAsEntry?: () => AwtEntry | null }>;
  files?: ArrayLike<File>;
}

/** The pages and the line each progress count the tray reads. */
interface AwtLines {
  passed: number;
  more: boolean;
}

/** The open Choose a Student box: the tray reads its own parts, which are always there. */
interface AwtPicker {
  closest(selector: string): Element | null;
  querySelector(selector: string): HTMLElement;
  querySelectorAll(selector: string): NodeListOf<HTMLElement>;
}

/* ── The Gradebook grid's chrome (teacher/gradebook-chrome.ts) ── */

/** One slanted header's two lines of text. */
interface GbcTitle {
  name: string;
  meta: string;
}

/** The column the rows are sorted by: its key, the direction, and for names, first or last. */
interface GbcSortCol {
  key: string;
  dir: string;
  by?: string;
}

/** The drafts to look at, counted by piece and by student (page-gradebook.js _countDrafts). */
interface GbcDrafts {
  total: number;
  byAid: Record<string, string[]>;
  returns: Record<string, unknown>;
  bySid: Record<string, boolean>;
}

/** The work to grade, counted by piece and by student (page-gradebook.js _countWork). */
interface GbcWork {
  total: number;
  n: Record<string, number>;
  byAid: Record<string, string[]>;
  bySid: Record<string, boolean>;
}

/** A draw of the grid as parts of HTML, so a patch can write only the parts that changed (page-gradebook.js _build). */
interface GbcDraw {
  cid: string;
  frame: string;
  sids: string[];
  rows: string[];
  rowheads: string[];
  stats: string;
  statsHead: string;
  toolbar: string;
}

/** A saved scroll position. */
interface GbcPos {
  top: number;
  left: number;
}

/* ── Dashboard student cards (teacher/dash-student-cards.ts) ── */

/** The trend arrow: its glyph, colour and what it means. */
interface DscTrend {
  glyph: string;
  color: string;
  label: string;
}

/** What a card's observation line is drawn from. */
interface DscObsSummary {
  dots: string[];
  daysSince: number | null;
  overdue: boolean;
  count: number;
  inTerm: boolean;
}

/** The term in view: its first and last day. */
interface DscTerm {
  startsOn: string;
  endsOn: string;
}

/** Where each card was before a redraw, by student id. */
interface DscBefore {
  rects: Record<string, DOMRect>;
}

/** What the dashboard hands the cards besides the students. */
interface DscFlags {
  [field: string]: unknown;
}

/** A scored piece of competency evidence as calc.js counts it: it has a score and a piece. */
type DscScore = FvScoreEntry & { score: number; assessmentId: string };

/* ── The grader's work pane (teacher/grader-view.ts) ── */

/** A dialog's work state: the page, the fit and percent, turns by file, and what the rubric column does. */
interface GvWork {
  page: number;
  fit: string;
  zoom: number;
  turns: Record<string, number>;
  focus: boolean;
  widths: Record<string, number | null>;
  place: 'beside' | 'over';
}

/** The point under the pane's centre: the page, and where on it. */
interface GvAnchor {
  sheet: HTMLElement;
  fx: number;
  fy: number;
  centre?: boolean;
}

/** The pane's scroll box, with what the zoom keeps on it between frames. */
interface GvScroll extends HTMLElement {
  _zoomAt?: { x: number; y: number } | null;
  _holdAt?: GvAnchor | null;
  _holdId?: number;
  _glideTimer?: ReturnType<typeof setTimeout>;
  _viewBound?: boolean;
}

/** The grader's dialog, with the work state the last layout used. */
interface GvDialog extends HTMLElement {
  _graderWork?: GvWork;
}

/** The room the pages have, in pixels. */
interface GvRoom {
  w: number;
  h: number;
}

/** The pane's centre on screen, and the scale the dialog's pop-in puts on it. */
interface GvMid {
  x: number;
  y: number;
  k: number;
}

/** What a layout may be told. */
interface GvLayoutOpts {
  glide?: boolean;
  hold?: boolean;
}

/** The grader's state as the pane reads it (assign-grader-work.js). */
interface GvGrader {
  work?: GvWork;
}

/* ── The Assignments screen of the student page (s/assignments.ts) ── */

/** What s/assignments.ts, s/quiz.ts and s/bulletins.ts add to StudentPage that the page asks for by name. */
interface StudentPageExtras {
  quizMarks: (view: SvView, state: StudentPageState) => void;
  quizWaiting: () => number;
  bulletinsOf: (state: StudentPageState) => unknown;
  bulletinNews: (state: StudentPageState) => Record<string, number> | null;
  iconCountView: (state: StudentPageState) => { on: boolean; busy: boolean; line: string } | null;
}

/** A page reply as the Assignments screen reads it: the pieces, each with the grade it may hold. */
interface AssignmentsReply {
  assessments?: Array<Record<string, unknown>>;
  [field: string]: unknown;
}

/** The page state as the Assignments screen reads it: what s/student.ts's typedef lists, and the bulletin and class-hold fields s/app.ts adds. */
type AssignmentsUiState = StudentPageState & { classHold?: string; bulletinFile?: string; bulletinPage?: number };

/* ── Reflect on Feedback (s/reflect.ts) ── */

/** The reflection open on screen: the piece, the student, the step and what has been typed. */
interface RflState {
  id: string;
  student: string;
  step: string;
  sense: string;
  plan: string;
  went: string;
  question: string;
  follow: string;
  asking: boolean;
  busy: boolean;
  message: string;
}
