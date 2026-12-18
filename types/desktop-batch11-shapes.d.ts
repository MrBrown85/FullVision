// Shapes for teacher/router.ts, teacher/dash-overview.ts, teacher/assign-list.ts,
// teacher/add-work-class.ts, teacher/rubric-bank.ts and teacher/report-one.ts, written so
// those files pass `tsc --strict`. The shared client shapes (FvCourse, FvStudent,
// FvAssessment, FvRubric and the rest) are in data-shapes.d.ts. No running code reads this file.

/** A page module the router opens: what it calls on the page. */
interface RouterPage {
  /** A method, so a page whose init reads its own known params (the student page needs an id) still fits. */
  init?(params: Record<string, string>): void;
  destroy?: Function;
  /** Draws the page again; the data layer calls it after a change (shared/data.ts). */
  render?: () => void;
}

/** One entry of the router's on-demand table: a page's scripts, or a feature's. */
interface RouterSpec {
  page?: string;
  title?: string;
  needs?: string[];
  scripts: string[];
}

/** A button press held while its scripts load. */
interface RouterPress {
  run: () => unknown;
  page: RouterPage | null;
}

/** What the Dashboard's top bar and overview panel are drawn from (teacher/dash-overview.ts). */
interface DashOverviewOpts {
  cid: string;
  allStudents: FvStudent[];
  classAvg?: number | null;
  classChange?: { dir: number; text: string; since: string } | null;
  missing?: unknown[];
}

/** The Students heading's search, Show and sort controls. */
interface DashStudentControlsOpts {
  sortMode: string;
  searchQuery: string;
  showFlaggedOnly: boolean;
  flagCount: number;
  extraSort?: { value: string; label: string } | null;
}

/** One part of the class's grade mix: its students and the level or letter it stands for. */
interface DashDistribution {
  ids: string[];
  level: string | number;
  label: string;
}

/** classWorkCounts's answer (teacher/grader-work.js): what waits in a class. */
interface DashWorkCounts {
  tograde: number;
  toreturn: number;
  groups?: number;
  revised?: number;
  oldest?: string | null;
}

/** A student's question the Inbox holds (DashInboxQuestions.questionsIn). */
interface DashInboxQuestion extends B20ReflectionRow {}

/** One row of Questions From Students. */
interface DashQuestionRow {
  cid: string;
  st: FvStudent;
  a: FvAssessment;
  text: string;
  at: string;
}

/** A category as the Assignments List reads it. */
interface AssignCategory {
  id: string;
  name?: string;
  weight?: number | string;
  displayOrder?: number;
}

/** A module as the Assignments List reads it. */
interface AssignModule {
  id: string;
  name?: string;
  color?: string;
}

/** A page of staged work: the thumbnail is what the screen draws. */
interface AwcPage {
  thumb?: Blob;
}

/** One file's pages, as a student's row holds them (teacher/add-work-stage.ts). */
interface AwcPiece {
  id: string;
  from?: string;
  pages: AwcPage[];
}

/** A student's row in the staging model. */
interface AwcRow {
  sid: string;
  pieces: AwcPiece[];
  onPaper?: boolean;
  had: string;
  choice?: string | null;
  note?: string;
}

/** A student's work already in, as the page reads it. */
interface AwcSubmission {
  on_paper?: boolean;
  files?: unknown[];
  links?: unknown[];
  sent_at?: string;
  created_at?: string;
}

/** What placing or moving a piece answers. */
type AwcPlaced =
  | { ok: true; piece: AwcPiece; moved?: undefined; reason?: undefined }
  | { ok: false; reason: string; piece?: undefined; moved?: undefined };

/** What moving pieces answers. */
type AwcMoved =
  | { ok: true; moved: AwcPiece[]; piece?: undefined; reason?: undefined }
  | { ok: false; reason: string; piece?: undefined; moved?: undefined };

/** A class and assessment as a target takes them. */
interface AwcClassRead {
  cid: string;
  aid: string;
  a: FvAssessment | null;
  name: string;
  list: FvStudent[];
  subs: Record<string, AwcSubmission | null>;
}

/** A class and assessment the page lists, with its own staging model. */
interface AwcTarget extends AwcClassRead {
  key?: string;
  home?: boolean;
  /** One class's own staging: what the whole set (AwcStage) asks of it. */
  stage: Pick<
    AwcStage,
    'rows' | 'row' | 'choices' | 'place' | 'move' | 'takeOff' | 'choose' | 'setOnPaper' | 'note' | 'counts'
  > &
    import('./strict/L0-05').StageRunTarget;
}

/** What a run answers (AddWorkTargets.run). */
interface AwcRunOut {
  closed?: boolean;
  stopped?: string | null;
  paper: number;
  said?: string;
}

/** The staging model and the set of targets (teacher/add-work-stage.ts, add-work-targets.js). */
interface AwcStage {
  rows(): AwcRow[];
  row(sid: string): AwcRow | null | undefined;
  choices(sid: string): string[];
  place(sid: string, given: { from?: string; pages: AwcPage[] }): AwcPlaced;
  move(from: string, to: string, pid: string): AwcMoved;
  takeOff(sid: string, pid: string): AwcPiece[];
  choose(sid: string, choice: string): void;
  setOnPaper(sid: string, on: boolean): void;
  note(sid: string, text: string): void;
  counts(): { ready: number; files: number; paper: number };
  buttonLabel(): string;
  footerText(): string;
  targets(): AwcTarget[];
  main(): AwcTarget;
  classes(): AwcTarget[];
  home(sid: string): AwcTarget | null;
  subs(): Record<string, AwcSubmission | null>;
}

/** The Waiting for a Student tray (teacher/add-work-tray.ts). */
interface AwcTray {
  html(): string;
  reading(): boolean;
  progress(): string;
  count(): number;
  click(btn: Element): void;
  change(input: Element): boolean;
  input(el: EventTarget | null): void;
  keydown(e: KeyboardEvent): boolean;
  placeItem(item: string, sid: string): void;
  hasFolder(dt: AwtDrop | null | undefined): boolean;
  takeDrop(dt: AwtDrop | null | undefined): void;
  take(files: unknown): Promise<unknown>;
  placeOrHold(pieces: AwcGiven[]): { placed: number; waiting: number };
  release(): void;
  items(): unknown[];
}

/** A piece handed to the page to place (Split the Scan, the tray). A For choice names its class and its assessment together, or neither. */
type AwcGiven = {
  sid: string;
  from?: string;
  pages: AwcPage[];
  scan?: boolean;
  byName?: boolean;
  url?: string;
} & ({ forAid?: undefined; forCid?: undefined } | { forAid: string; forCid: string });

/** What drawing the page again may keep or move. */
interface AwcDrawOpts {
  focus?: string | null;
  fallback?: string;
  glide?: string[];
  glideFrom?: Record<string, DOMRect>;
}

/** What the page holds while it is open. */
interface AwcState {
  cid: string;
  aid: string;
  a: FvAssessment;
  list: FvStudent[];
  byId: Record<string, FvStudent>;
  subs: Record<string, AwcSubmission | null>;
  layout: string;
  view: string;
  busy: boolean;
  progress: string;
  reading: Record<string, number>;
  urls: Record<string, string>;
  moveMenu: { sid: string | null; pid: string | null } | null;
  drag: { tray?: string; sid?: string; pid?: string; el: Element } | null;
  over: Element | null;
  headNote: string;
  added: number;
  paperSet: number;
  stillNotIn: string[];
  leftAlone: Record<string, boolean>;
  paperDone: Record<string, boolean | string>;
  scanOrder: string[];
  byName: Record<string, boolean>;
  addedSids: string[];
  addedAny: Record<string, boolean>;
  overlay: HTMLElement;
  opener: HTMLElement | null;
  onClose: (() => void) | null;
  stage: AwcStage;
  tray: AwcTray;
  twoState?: { reading?: string } | null;
}

/** What the two-classes screen may use of the page. */
interface AwcCtx {
  state(): AwcState | null;
  draw(o?: AwcDrawOpts): void;
  release(pieces: AwcPiece[]): void;
  read(cid: string, aid: string): AwcClassRead | null;
  students(cid: string, a: FvAssessment): FvStudent[];
  offered(cid: string, a: FvAssessment | null): boolean;
  full(s: AwcState, sid: string): string;
}

/** The calls a run makes for one student's work. */
interface AwcApi {
  add(sid: string, pages: AwcPage[], mode: string): Promise<AwcResult | null>;
  replace(sid: string, pages: AwcPage[]): Promise<AwcResult | null>;
  paper(sids: string[]): Promise<AwcResult | null>;
}

/** A write's answer. */
interface AwcResult {
  result?: string;
}

/** How a rubric's competencies land in another class (teacher/rubric-bank.ts matchInfo). */
interface RbMatch {
  total: number;
  matched: number;
  byTag: Record<string, boolean>;
}

/** How a class has scored on a rubric (teacher/rubric-bank.ts classStats): students per level. */
interface RbStats {
  assessments: number;
  scores: number;
  byCrit: Record<string, Record<number, number>>;
  custom: boolean;
  overall: Record<number, number>;
  overallCount: number;
}

/** What the read-only rubric grid may add. */
interface RbGridOpts {
  srcCid?: string;
  match?: RbMatch;
  rowExtra?: (c: FvCriterion) => string;
  stats?: RbStats | null;
}

/** A choice of a part's option. */
interface ROChoice {
  v: unknown;
  label: string;
}

/** One option of a part (teacher/report-one.ts PARTS, or a block's own). */
interface ROOption {
  key: string;
  label: string;
  def?: unknown;
  choices?: (ROChoice | number)[];
  showIf?: { key: string; v?: unknown; not?: unknown };
  hideIn?: string[];
  labelIn?: Record<string, string>;
  offered?: (cid: string) => boolean;
  text?: boolean;
  date?: boolean;
}

/** An option as the panel draws it. */
interface ROPanelOption {
  key: string;
  label: string;
  kind: string;
  value?: unknown;
  choices?: ROChoice[];
  long?: boolean;
  min?: unknown;
  max?: unknown;
}

/** A part of One Report. */
interface ROPartDef {
  label: string;
  group: number;
  locked?: boolean;
  own?: boolean;
  half?: boolean;
  pinned?: boolean;
  wording?: boolean;
  legacy?: boolean;
  title?: string;
  split?: string;
  notIn?: string[];
  hide?: string[];
  labelIn?: Record<string, string>;
  fixed?: Record<string, unknown>;
  rows?: { sel: string; name: string };
  options?: ROOption[];
  offered?: (cid: string) => boolean;
}

/** A Setup: a starting list of parts. */
interface ROSetup {
  id: string;
  name: string;
  blurb: string;
  parts: string[];
  feedback: Record<string, boolean>;
}

/** A Feedback Pages switch. */
interface ROFeedback {
  key: string;
  opt: string;
  label: string;
}

/** What was changed for one student only. */
interface ROPer {
  on: string[];
  off: string[];
  removed: Record<string, string[]>;
}

/** The model, saved as reportConfig.one. */
interface ROModel {
  v: number;
  setup: string;
  parts: string[];
  feedback: Record<string, boolean>;
  options: Record<string, Record<string, unknown>>;
  lines: Record<string, number>;
  removed: Record<string, string[]>;
  titles: Record<string, string>;
  wording: Record<string, unknown>;
  perStudent: Record<string, ROPer>;
}

/** A model as it was saved, before it is read. */
interface RORaw {
  parts?: unknown;
  perStudent?: unknown;
  options?: unknown;
  feedback?: unknown;
  lines?: unknown;
  removed?: unknown;
  setup?: unknown;
  titles?: unknown;
  wording?: unknown;
}

/** A class's saved report settings. */
interface RORc {
  commentSettings?: Record<string, unknown>;
  progressMode?: string;
  form?: unknown;
  one?: unknown;
  gradeReport?: unknown;
}

/** A built form (ReportSheets, v6) as One Report reads it. */
interface ROForm {
  id?: string;
  pinned?: string;
  perStudent?: Record<string, unknown>;
  sides: {
    rows: {
      cells: { block: string; options?: Record<string, unknown>; noEvidence?: unknown; lines?: number }[];
    }[];
  }[];
}

/** A block's cell, as ReportSheets draws it. */
interface ROCell {
  block: string;
  size: string;
  options: Record<string, unknown>;
  noEvidence?: unknown;
  lines?: number;
}

/** The Assessments part's choices, as GradeReport reads them. */
interface ROListOpts {
  summary: boolean;
  ungraded: boolean;
  numbers: boolean;
  order: string;
  name: string;
  omit: Record<string, boolean>;
  hide: Record<string, boolean>;
  percent: boolean;
  word: boolean;
  catGrade: boolean;
  organize: unknown;
  per: unknown;
  columns: string;
  range: unknown;
  missingOnly: boolean;
}

/** A part drawn and measured for one student. */
interface ROLayoutCell {
  key: string;
  size: string;
  html: string;
  px?: number;
  rows?: number[];
  chrome?: number;
  keep?: boolean[];
  measured?: boolean;
}

/** A part as the packer takes it. */
interface ROPackCell {
  id: string;
  size: string;
  px?: number;
  rows?: number[];
  chrome?: number;
  keep?: boolean[];
  pieceH?: (start: number, end: number) => number;
}

/** A row of a side, as ReportSheets.pack answers. */
interface RORow {
  y?: number;
  h: number;
  carried?: boolean;
  cells: { id: string; size: string; h?: number; part?: { start: number; end: number } }[];
}

/** A side of the packed report. */
interface ROSide {
  over?: boolean;
  kind?: string;
  head?: boolean;
  pinned?: { h: number } | null;
  rows: (RORow & { y: number })[];
}
