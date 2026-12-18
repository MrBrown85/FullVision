// Shapes for teacher/dash-insights.ts, teacher/report-one-panel.ts, teacher/report-one-page.ts,
// teacher/report-one-words.ts and teacher/report-one-comment.ts, written so those files pass
// `tsc --strict`. The shared client shapes (FvCourse, FvStudent, FvSection and the rest) are in
// data-shapes.d.ts. No running code reads this file.

/** One competency or folder as a column of the dashboard (DashInsights.columns). */
interface DashCol {
  key: string;
  which: { sectionId?: string; groupId?: string };
  label: string;
  title: string;
  note?: string;
  color: string;
  sectionIds: string[];
}

/** A next step, with the competency it is for named when its column is a folder. */
interface DashNext {
  text: string;
  label: string;
}

/** The segment of a column's bar a teacher opened: the column, and its level. */
interface DashPop {
  key: string;
  level: number;
}

/** One piece of work labelled Missing ('ns') or Late ('late') for a student. */
interface DashMissingItem {
  kind: string;
  student: FvStudent;
  assessment: FvAssessment;
}

/** The grid's sort: a column key and its direction. */
interface DashGridSort {
  key: string;
  dir: string;
}

// ── One Report: what the Reports page (teacher/page-reports.ts _oneApi) gives the panel and the page ──

/** The class laid out: how many sheets each student needs, and who has no comment. */
interface ROFit extends ReportsFitSummary {
  sheets: number;
  over?: string[];
  noComment?: unknown[];
}

/** What One Report's panel and page read and change the report with. */
interface ROApi {
  cid: string;
  model: () => ROModel;
  set: (model: ROModel, label?: string) => void;
  student: () => FvStudent | null | undefined;
  students: () => FvStudent[];
  /** The student a change is kept for, or null when it is the class's. */
  scope: () => string | null;
  setScope: (forStudent: boolean) => void;
  goStudent: (sid: string) => void;
  view: () => string;
  ctx: () => ReportBlockCtx;
  paper: () => string;
  fit: () => ROFit | null | undefined;
  redraw: (sid?: string) => void;
  announce: (text: string) => void;
}

/** Who a change in the panel is for: the student it is kept for (null for the class), the student on the canvas, and their first name. */
interface ROWho {
  sid: string | null;
  csid: string | null;
  first: string;
}

/** One row of the panel: the list it is in, whether the part is on, and who a change is for. */
interface ROPanelCtx extends ROWho {
  list: string;
  on: boolean;
}

/** A pointer drag of a part in the panel. */
interface RODragState {
  key: string;
  item: HTMLElement;
  list: HTMLElement;
  moved: boolean;
}

// ── teacher/report-one-page.ts: what One Report's page adds to the sheets ──

/** A node on the page that this file's controls point back to (or from). */
interface ROPageNode extends HTMLElement {
  /** On a row: its − button. */
  _oneBtn?: HTMLElement;
  /** On a − button: its row. */
  _oneRow?: ROPageNode;
  /** On the preview: its listeners are bound. */
  _onePage?: boolean;
}

/** A box's position, as getBoundingClientRect gives it. */
interface ROBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** One part's rows, read once and then given their − buttons. */
interface ROPageJob {
  key: string;
  rows: NodeListOf<ROPageNode>;
  sheet: HTMLElement;
  layer: Element;
  sr?: ROBox;
  scale?: number;
  rects?: ROBox[];
}

/** Where focus goes back to when a dialog closes. */
interface RODlgOpener {
  el: HTMLElement | null | undefined;
  action: string | null;
  part: string;
}

/** The open dialog: Choose Assessments, or Edit Questions and Edit Wording. */
interface RODlg {
  kind: string;
  key: string;
  overlay: HTMLElement;
  card: HTMLElement;
  opener: RODlgOpener;
  q: string;
  work: ReportWording | null;
  timer: ReturnType<typeof setTimeout> | null;
}

/** One assessment of Choose Assessments (ReportOne.rowsOf), with who left it off. */
interface ROPickRow {
  key: string;
  label: string;
  sub?: string;
  result?: string;
  missing?: boolean;
  removed?: boolean;
  classOff?: boolean;
  ownOff?: boolean;
}

// ── teacher/report-one-words.ts: the wording edited where it prints ──

/** The marks report-one-words.js leaves on page elements, to find its controls again. */
interface HTMLElement {
  /** On a row: its ⋯ button. */
  _oneMore?: HTMLElement;
  /** On a rated row: its ⠿ grip. */
  _oneGrip?: HTMLElement;
  /** On a ⋯ button or grip: its row. */
  _oneRow?: HTMLElement;
  /** On words showing {name}: what showed before the raw words were put in. */
  _oneShown?: string | null;
  /** On a sheet: the rows it holds, to find the one a pointer is beside. */
  _oneWRows?: HTMLElement[];
  /** On the preview: its listeners are bound. */
  _oneWords?: boolean;
  /** On the preview (report-one-comment.js): its listeners are bound. */
  _oneComment?: boolean;
}

/** A row of a reflection or the response, and the part it is in. */
interface RWRow {
  el: HTMLElement;
  cell: HTMLElement;
  rect: DOMRect;
  cr: DOMRect;
}

/** One sheet's rows, read once and then given their ⋯ and ⠿. */
interface RWJob {
  sheet: HTMLElement;
  rows: RWRow[];
  sr: DOMRect;
  zoom: number;
}

/** The words being typed in. */
interface RWEdit {
  el: HTMLElement;
  key: string;
  path: string;
  orig: string;
}

/** The open ⋯ menu. */
interface RWMenu {
  el: HTMLElement;
  btn: HTMLElement;
  key: string;
  path: string;
}

/** A row to type in, put on the page where a new one will go. */
interface RWBlank {
  key: string;
  field: string;
  at: number;
  g: string;
  el?: HTMLElement | null;
}

/** A place a + can add at: under a row, a heading or a question. */
interface RWSpot {
  key: string;
  y: number;
  cr: DOMRect;
  at?: number;
  g?: string;
  q?: number;
  acts: string[];
  d?: number;
}

/** The + between two rows. */
interface RWIns {
  el: HTMLElement;
  sheet: HTMLElement;
  spot: RWSpot;
  zoom: number;
  parted: HTMLElement[];
  open: boolean;
}

/** A row in a drag: where it was at the press. */
interface RWDragRow {
  el: HTMLElement;
  head: boolean;
  empty: boolean;
  i: number;
  sheet: HTMLElement;
  table: HTMLElement | null;
  rect: DOMRect;
  zoom: number;
}

/** A statement or a heading being dragged. */
interface RWDrag {
  api: ROApi;
  key: string;
  w: ReportWording;
  isHead: boolean;
  idx: number;
  all: RWDragRow[];
  dragged: RWDragRow[];
  cands: RWDragRow[];
  x: number;
  y: number;
  y0: number;
  grab: number;
  h: number;
  b: number;
  pane: HTMLElement | null;
  top0: number;
  from: HTMLElement | null;
  frame: number;
}

/** A run of statements under one heading: [start, end), and the heading's words. */
interface RWBlock {
  start: number;
  end: number;
  group: string;
}

// ── teacher/report-one-comment.ts: the Teacher Comment edited where it prints ──

/** What an open of the editor or the save question is asked with. */
interface RCOpts {
  open?: boolean;
  why?: string | null;
  then?: (() => void) | null;
  fromWrite?: boolean;
}

/** The open editor. */
interface RCEdit {
  el: HTMLElement;
  ta: HTMLTextAreaElement;
  cid: string;
  termId: string | undefined;
  sid: string;
  key: string;
  base: string;
  before: string | undefined;
  fromWrite: boolean;
  then: (() => void) | null;
}

/** The open save question. */
interface RCAsk {
  el: HTMLElement;
  sid: string;
  key: string;
  then: (() => void) | null;
}

/** What to open once a student is drawn. */
interface RCPending extends RCOpts {
  sid: string;
}
