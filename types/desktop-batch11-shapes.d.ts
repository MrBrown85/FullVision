// Shapes for teacher/router.ts, teacher/dash-overview.ts, teacher/assign-list.ts,
// teacher/add-work-class.ts, teacher/rubric-bank.ts and shared/report-one.ts, written so
// those files pass `tsc --strict`. The shared client shapes (FvCourse, FvStudent,
// FvAssessment, FvRubric and the rest) are in data-shapes.d.ts. No running code reads this file.

/** A page of staged work: the thumbnail is what the screen draws. */
interface AwcPage {
  thumb?: Blob;
}

/** One file's pages, as a student's row holds them (shared/add-work-stage.ts). */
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

/** The staging model and the set of targets (shared/add-work-stage.ts, add-work-targets.js). */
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

/** A choice of a part's option. */
interface ROChoice {
  v: unknown;
  label: string;
}

/** One option of a part (shared/report-one.ts PARTS, or a block's own). */
interface ROOption {
  key: string;
  label: string;
  def?: boolean | string | number;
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
  form?: RsSaved;
  one?: unknown;
  gradeReport?: GradeReportListOpts;
}

/** A built form (ReportSheets, v6) as One Report reads it. */
type ROForm = RsForm;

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
