// Shapes for teacher/router.ts, teacher/dash-overview.ts, teacher/assign-list.ts,
// teacher/add-work-class.ts, teacher/rubric-bank.ts and shared/report-one.ts, written so
// those files pass `tsc --strict`. The shared client shapes (FvCourse, FvStudent,
// FvAssessment, FvRubric and the rest) are in data-shapes.d.ts. No running code reads this file.

/** A student's work already in, as the page reads it. */
interface AwcSubmission {
  on_paper?: boolean;
  files?: unknown[];
  links?: unknown[];
  sent_at?: string;
  created_at?: string;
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
