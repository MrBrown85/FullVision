// Shapes for teacher/report-sheets.js (the report form as sides of rows), written so that file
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
  model: { perStudent: Record<string, unknown>; [k: string]: unknown };
  day: unknown;
}

/** A student's layouts kept by what they were drawn from. */
interface RsKept {
  key: string;
  r: RsLaid;
}
