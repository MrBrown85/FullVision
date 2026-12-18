// Shapes for teacher/report-sheets.ts (the report form as sides of rows), written so that file
// passes `tsc --strict`. Students are FvStudent (data-shapes.d.ts) and what a block is drawn for is
// ReportBlockCtx (report-blocks-shapes.d.ts). No running code reads this file.

/** One option a block offers in the designer. */
interface RsOption {
  key: string;
  label: string;
  /** The default: a switch, a choice or a number of lines. */
  def: boolean | string | number;
  /** Numbers, or { v, label } pairs. */
  choices?: (number | { v: string; label: string })[];
  groups?: boolean;
  /** Grading styles this option is not offered in. */
  hideIn?: string[];
  /** A label that replaces `label` in a grading style. */
  labelIn?: Record<string, string>;
}

/** One entry of the BLOCKS registry. */
interface RsBlockDef {
  label: string;
  locked?: boolean;
  half?: boolean;
  group?: string | null;
  noEvidence?: boolean;
  table?: boolean;
  retired?: boolean;
  fill?: boolean;
  lines?: number;
  minLines?: number;
  maxLines?: number;
  linesLabel?: string;
  pinnable?: boolean;
  options?: RsOption[];
}

/** A paper by name: inches and the CSS page size. */
interface RsPaper {
  w: number;
  h: number;
  size: string;
}

/** One cell of a form: a block at a size, with its options. */
interface RsCell {
  block: string;
  size?: string;
  options?: Record<string, unknown>;
  noEvidence?: string;
  lines?: number;
  [k: string]: unknown;
}

interface RsRow {
  cells: RsCell[];
}

interface RsSide {
  rows: RsRow[];
}

/** A saved form at the current version (6). */
interface RsForm {
  v: number;
  id: string;
  name: string;
  type: string;
  sides: RsSide[];
  pinned: string | null;
  perStudent: Record<string, { hide: string[] }>;
  folded?: Record<string, number>;
}

/** A cell as an earlier version, or a hand, saved it: v3 to v5 fields as well as v6. */
interface RsLegacyCell {
  block: string;
  size?: string;
  span?: number | string;
  height?: string;
  lines?: number | string;
  options?: Record<string, unknown>;
  noEvidence?: string;
}

interface RsLegacyRow {
  cells: RsLegacyCell[];
}

/** A v3 list item: a block, or a pair of them. */
interface RsV3Item {
  block: string;
  pair?: { block: string }[];
  room?: { lines?: number };
  pinned?: boolean;
}

/** A v5 block on the page grid. */
interface RsV5Block {
  block: string;
  x: number;
  y: number;
  w: number;
  h: number | null;
  options?: Record<string, unknown>;
  noEvidence?: string;
}

/** What `normalizeForm` is given: any version, any hand. Fields are read after a check of the version. */
interface RsSaved {
  v?: number;
  id?: string;
  name?: string;
  type?: string;
  pinned?: string | null;
  perStudent?: Record<string, { hide?: string[] }>;
  folded?: Record<string, unknown>;
  front?: (RsV3Item | null)[];
  back?: (RsV3Item | null)[];
  pages?: ({ rows?: RsLegacyRow[]; blocks?: RsV5Block[] } | null)[];
  sides?: RsSide[];
}

/** A v3 form. */
interface RsV3 {
  id?: string;
  name?: string;
  type?: string;
  front?: (RsV3Item | null)[];
  back?: (RsV3Item | null)[];
}

/** A v4 form: pages of rows of cells with spans. */
interface RsV4 {
  id?: string;
  name?: string;
  type?: string;
  pinned?: string | null;
  perStudent?: Record<string, { hide?: string[] }>;
  pages: ({ rows?: RsLegacyRow[] } | null)[];
}

/** A v5 form: pages of rectangles. */
interface RsV5 {
  id?: string;
  name?: string;
  type?: string;
  pinned?: string | null;
  perStudent?: Record<string, { hide?: string[] }>;
  pages?: ({ blocks?: RsV5Block[] } | null)[];
}

/** The options a cell hands to its block: the registry's defaults, the cell's own, its rules. */
interface RsOptionsOut {
  size: string;
  lines?: number;
  noEvidence?: string;
  [k: string]: unknown;
}

/** One cell as the rows engine packs it. */
interface RsPackCell {
  id: string;
  size: string;
  /** The height the student's content takes at the cell's width. */
  px: number;
  rows?: number[];
  chrome?: number;
  /** The measured height of rows [start, end) printed as one piece. */
  pieceH?: (start: number, end: number) => number;
  /** keep[i] is true on a row kept with the one under it. */
  keep?: boolean[];
}

/** A cell that is a table: it has rows to cut at. */
interface RsPackTable extends RsPackCell {
  rows: number[];
  chrome: number;
}

/** A row waiting to be placed on a side. */
interface RsQueuedRow {
  h: number;
  cells: RsPackCell[];
  from: number;
  resume?: undefined;
  start?: undefined;
}

/** A table begun on an earlier side, going on at `start`. */
interface RsQueuedResume {
  resume: RsPackTable;
  start: number;
  from: number;
}

/** A cell as placed on a side. */
interface RsPlacedCell {
  id: string;
  size: string;
  h: number;
  part?: { start: number; end: number };
}

interface RsPackRow {
  y: number;
  h: number;
  cells: RsPlacedCell[];
  carried?: boolean;
}

interface RsPackSide {
  rows: RsPackRow[];
  kind: string;
  from: number | null;
  head: boolean;
  pinned?: { id: string; size: string; h: number; y: number };
  passed?: boolean;
}

interface RsPackOpts {
  /** A side's height. */
  H: number;
  gap?: number;
  pinned?: string | null;
  /** The px of the line naming the student at the top of every side after the Front. */
  head?: number;
}

interface RsPacked {
  sides: RsPackSide[];
  after: string[];
  continued: string[];
  over: boolean;
}

/** One student's laid-out report (ReportOne.layoutStudent). */
interface RsLaid {
  html: string;
  sheets: number;
  sides: number;
  continued: string[];
  after: string[];
  over: boolean;
  feedbackOver?: boolean;
  gradeOver?: boolean;
  used: number;
  free: unknown[];
  noComment: boolean;
  noAttendance: boolean;
  badge: string;
  hash?: string;
}

/** How a layout function is called. */
interface RsLayoutOpts {
  paper: string;
  stage: HTMLElement;
}

type RsLayoutFn = (cid: string, st: FvStudent, ctx: ReportBlockCtx, o: RsLayoutOpts) => RsLaid;

/** One student's line in a class summary. */
interface RsStudentFit {
  sheets: number;
  sides: number;
  over: boolean;
  feedbackOver: boolean;
  gradeOver: boolean;
  continued: string[];
  after: string[];
  badge: string;
  noComment: boolean;
  noAttendance: boolean;
  name: string;
  used: number;
  free: unknown[];
  html?: string;
  hash?: string;
}

interface RsSummary {
  students: number;
  sheets: number;
  pages: number;
  continued: string[];
  over: string[];
  noComment: string[];
  noAttendance: string[];
  perStudent: Record<string, RsStudentFit>;
  sideHeight?: number;
}

interface RsPreviewOpts {
  preview: HTMLElement;
  paper: string;
  layout: RsLayoutFn;
  cid: string;
  students: FvStudent[];
  ctx: ReportBlockCtx;
}

interface RsSummaryOpts {
  paper: string;
  layout: RsLayoutFn;
}

interface RsLaterOpts extends RsSummaryOpts {
  /** Runs each piece (in the page's set of scores). */
  run?: (fn: () => void) => unknown;
  /** False stops the run before the next piece. */
  alive: () => boolean;
  /** The summary, or null when a layout throws. */
  done: (summary: RsSummary | null) => void;
}

/** What the Reports page's kept layouts read each time. */
interface RsNow {
  cid: string;
  ctx: ReportBlockCtx;
  paper: string;
  set: unknown;
  model: ROModel | { perStudent: Record<string, unknown>; [k: string]: unknown };
  day: unknown;
}

/** A student's layouts kept by what they were drawn from. */
interface RsKept {
  key: string;
  r: RsLaid;
}

// ── s/questionnaire.ts: the questionnaire on the student page ──────────────────────────────────
// What the `form` route gives the page, and what its screens pass between their own functions.
// The page's state is StudentPageState (s/student.ts); its pieces that stay `any` there are read
// here through these shapes.

/** What a question's builder set on it (each kind reads its own). */
interface SqOptions {
  optional?: boolean;
  required?: boolean;
  starters?: string[];
  labels?: string[];
  choices?: string[];
  multiple?: boolean;
  other?: boolean;
  levels?: number;
  low?: string;
  high?: string;
  statements?: string[];
  subtitle?: string;
}

/** One question of a part. */
interface SqQuestion {
  id: string;
  kind: string;
  prompt?: string;
  options?: SqOptions | null;
  core_ids?: string[];
  teacher_only?: boolean;
  repeated_key?: string;
}

/** One part: a questionnaire, a Core Competency reflection, a Goal Check-In or a teacher's own. */
interface SqPart {
  id?: string;
  kind: string;
  title: string;
  theme?: string;
  grade?: number | string | null;
  closes_on?: string | null;
  questions?: SqQuestion[];
}

/** A questionnaire as the `form` route gives it (and as Demo Mode and the preview make it). */
interface SqData {
  ok?: boolean;
  token?: string;
  check?: string | null;
  student?: { first_name?: string };
  course: { name: string; block?: string };
  parts: SqPart[];
  context?: { course_goal?: { text?: string; at?: string } };
}

/** A scale4 answer: one level, or a level for each Core Competency, and the why. */
interface SqScaleAnswer {
  level?: number;
  levels?: Record<string, number>;
  why?: string | Record<string, string>;
}

/** One answer, by the kind of its question. */
type SqAnswer = string | number | string[] | SqScaleAnswer | null | undefined;

/** A run of questions in a Goal Check-In: its first question's kind, and the questions. */
interface SqGoalGroup {
  lead: string;
  items: SqQuestion[];
}

/** A control the page drew: it always carries the data- fields its handler reads. */
type SqEl = HTMLElement & { dataset: Record<string, string> };
type SqInput = HTMLInputElement & { dataset: Record<string, string> };

/** A question of the teacher's builder draft left for the preview. */
interface SqDraftQuestion {
  id?: string | number | null;
  kind: string;
  prompt: string;
  options?: SqOptions | null;
}

interface SqDraft {
  questions: SqDraftQuestion[];
  course?: { name?: unknown };
  title?: unknown;
  description?: unknown;
}

/** What s/questionnaire.ts adds to StudentPage beyond StudentPageExtras. */
interface SqPageExtras {
  demoCustom: () => SqData;
}

// ── teacher/export-all.ts: Download All My Data ────────────────────────────────────────────────
// `rows()` returns plain sheets; `workbook()` turns them into an ExcelJS workbook. The sheet and
// option shapes below are what those two hand each other.

/** A cell of a list sheet: text, a figure or a 'YYYY-MM-DD' date. */
type ExValue = string | number;

/** One column of a list sheet. */
interface ExColumn {
  header: string;
  width: number;
  date?: boolean;
  wrap?: boolean;
}

/** The class's gradebook sheet: one row per student and one column per assessment. */
interface ExGrid {
  name: string;
  className: string;
  dates: string[];
  categories: string[];
  header: string[];
  rows: { cells: ExValue[]; levels: (string | number)[] }[];
  average: string[];
}

/** The first sheet: what the file holds. */
interface ExContentsSheet {
  name: string;
  teacher: string;
  date: string;
  lines: ExValue[][];
  notes: string[];
  grid?: undefined;
  columns?: undefined;
}

/** A sheet that is the gradebook of one class. */
interface ExGridSheet {
  name: string;
  grid: ExGrid;
  about: string;
  lines?: undefined;
  columns?: undefined;
}

/** A sheet of rows under column headings. */
interface ExListSheet {
  name: string;
  about: string;
  columns: ExColumn[];
  rows: ExValue[][];
  lines?: undefined;
  grid?: undefined;
}

type ExSheet = ExContentsSheet | ExGridSheet | ExListSheet;

/** A student's questionnaire answer (StudentVoice.entries). */
interface ExAnswer {
  text?: unknown;
  num?: unknown;
  json?: unknown[] | ExAnswerJson | null;
}

interface ExEntry {
  title?: string;
  at?: string;
  items?: { q?: { prompt?: string }; v?: ExAnswer | null }[];
}

/** Who has seen a bulletin and how they reacted (getBulletinSeen's answer). */
interface ExBulletinSeen {
  ok?: boolean;
  seen?: string[];
  reactions?: Record<string, string[]>;
}

/** One try a student sent on a quiz. */
interface ExQuizTry {
  try?: number;
  started_at?: string;
  sent_at?: string;
  marked?: {
    earned?: number;
    possible?: number;
    questions?: Record<string, { earned: number; result: string }>;
  } | null;
  answers?: { question_id: string; answer?: unknown; given_points?: number | null; note?: string }[];
}

/** A piece's quiz and its tries, as read once for the file. */
interface ExQuizRead {
  quiz: QuizReply | null;
  tries: { students?: { enrollment_id: string; tries?: ExQuizTry[] }[] } | null;
}

/** What `rows()` is asked. */
interface ExOpts {
  cids?: string[];
  teacher?: string;
  date?: string;
  entries?: ((cid: string, sid: string) => ExEntry[]) | null;
  bulletinSeen?: ((cid: string, id: string) => ExBulletinSeen | null) | null;
  quizzes?: ((cid: string, aid: string) => ExQuizRead | null) | null;
}

/** The corner of ExcelJS the export uses (a cell, a row, a sheet, a workbook). */
interface ExCellApi {
  numFmt?: string;
  alignment?: object;
  fill?: object;
  font?: object;
}

interface ExRowApi {
  font?: object;
  fill?: object;
  alignment?: object;
  border?: object;
  getCell(n: number): ExCellApi;
}

interface ExWorksheet {
  columns: { header?: string; width: number }[];
  views: object[];
  autoFilter: string;
  getRow(n: number): ExRowApi;
  addRow(values: unknown[]): ExRowApi;
}

interface ExWorkbook {
  creator: string;
  created: Date;
  addWorksheet(name: string, opts?: object): ExWorksheet;
  xlsx: { writeBuffer(): Promise<BlobPart> };
}

/** A handout or link on an assessment (getAssessmentResources). */
interface ExResource {
  kind: string;
  title?: string;
  pageCount?: number;
  bytes?: number;
  url?: string;
}

/** What a questionnaire answer's `json` holds when it is a self-assessment or a set of named answers. */
interface ExAnswerJson {
  levels?: Record<string, unknown>;
  why?: Record<string, unknown> | string;
  [k: string]: unknown;
}

// ── teacher/page-observations.ts: the Observations page ────────────────────────────────────────

/** A document listener the page added, kept so destroy() can take it off. */
interface ObListener {
  type: string;
  /** The handlers read different event kinds (click, input, key, a custom event); each is typed by its own where it is added. */
  handler: (e: Event) => void;
  options?: boolean | AddEventListenerOptions;
}

/** An observation deleted and waiting on its Undo toast. */
interface ObPending {
  cid: string;
  sid: string;
  id: string;
}

/** A row of the tag menu (ObsCapture.tagMenuItems): a section heading or a tag. */
interface ObTagMenuItem {
  type: string;
  key: string;
  label: string;
  color: string;
}

/** What the filter bar and its panel draw (obs-toolbar.js). */
interface ObBarState {
  cid: string;
  search: string;
  students: FvStudent[];
  concerns: number | null;
  f: {
    students: string[];
    tags: string[];
    types: string[];
    contexts: string[];
    date: 'week' | 'term' | 'custom' | null;
    from: string;
    to: string;
    concerns: boolean;
  };
}

/** The first and last day a date filter allows ('' for no limit). */
interface ObDateBounds {
  from: string;
  to: string;
}

/** What fv:id-rekeyed says when a saved record takes its server id. */
interface ObRekey {
  cid: string;
  kind: string;
  from: string;
  to: string;
}

/** Events the page reads from document, with the element they came from as the page's markup makes it. */
type ObTarget = HTMLInputElement & { dataset: Record<string, string> };
type ObMouse = MouseEvent & { target: ObTarget };
type ObInputEvent = Event & { target: ObTarget };
type ObKeyEvent = KeyboardEvent & { target: ObTarget };

/** What the page is opened with (the route's params). */
interface ObParams {
  course?: string;
  student?: string;
  ob?: string;
}

/** The one custom event on document that carries a typed detail: a saved record took its server id (shared/data.ts _rekeyEverywhere). */
interface DocumentEventMap {
  'fv:id-rekeyed': CustomEvent<ObRekey>;
}
