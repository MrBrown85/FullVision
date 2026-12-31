// Shapes for shared/report-sheets.ts (the report form as sides of rows), written so that file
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
