// Shapes for teacher/dash-insights.js, teacher/report-one-panel.js, teacher/report-one-page.js,
// teacher/report-one-words.js and teacher/report-one-comment.js, written so those files pass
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

// ── One Report: what the Reports page (teacher/page-reports.js _oneApi) gives the panel and the page ──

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
  fit: () => ROFit | null;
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
