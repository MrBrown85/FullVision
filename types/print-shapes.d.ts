// Shapes for the print and report files (shared/grade-report.ts, rubric-print.js, grades-print.js,
// report-sheets.js), written so those files pass `tsc --strict`. Students, assessments, sections and
// tags are the shapes in data-shapes.d.ts. These are what the print files pass between their own
// functions. No running code reads this file.

// ── shared/grade-report.ts ──────────────────────────────────

/** The class's Quick Report choices, with the defaults filled in (GradeReport.options). */
interface GradeReportChoices {
  summary: boolean;
  ungraded: boolean;
  numbers: boolean;
  order: string;
  name: string;
  feedback: boolean;
  rubrics: boolean;
  comments: boolean;
  observations: boolean;
  termComment: boolean;
  range: string;
  missingOnly: boolean;
}

/** One of the choices that is a tick box. */
type GradeReportFlag =
  | 'summary'
  | 'ungraded'
  | 'numbers'
  | 'feedback'
  | 'rubrics'
  | 'comments'
  | 'observations'
  | 'termComment'
  | 'missingOnly';

/** What a caller passes: the saved choices, and what One Report's Assessments part adds (ReportOne _listOpts). */
interface GradeReportListOpts extends Partial<GradeReportChoices> {
  /** The assessments left off the list, by id. */
  omit?: Record<string, boolean>;
  organize?: string;
  catGrade?: boolean;
  per?: number | string;
  columns?: string;
  /** Columns left off. */
  hide?: Record<string, boolean>;
  word?: boolean;
  percent?: boolean;
}

// ── teacher/rubric-print.ts ──────────────────────────────────

// ── teacher/grades-print.ts ──────────────────────────────────
