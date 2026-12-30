// Shapes for teacher/dash-insights.ts, teacher/report-one-panel.ts, teacher/report-one-page.ts,
// teacher/report-one-words.ts and teacher/report-one-comment.ts, written so those files pass
// `tsc --strict`. The shared client shapes (FvCourse, FvStudent, FvSection and the rest) are in
// data-shapes.d.ts. No running code reads this file.

// ── One Report: what the Reports page (teacher/page-reports.ts _oneApi) gives the panel and the page ──

// ── teacher/report-one-page.ts: what One Report's page adds to the sheets ──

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

// ── teacher/report-one-comment.ts: the Teacher Comment edited where it prints ──
