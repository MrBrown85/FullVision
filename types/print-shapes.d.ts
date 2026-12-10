// Shapes for the print and report files (teacher/grade-report.js, rubric-print.js, grades-print.js,
// report-sheets.js), written so those files pass `tsc --strict`. Students, assessments, sections and
// tags are the shapes in data-shapes.d.ts. These are what the print files pass between their own
// functions. No running code reads this file.

// ── teacher/grade-report.js ──────────────────────────────────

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

/** The term a report is drawn for. */
interface PrintTermCtx {
  termId?: string;
  termLabel?: string;
}

/** One row of the Assessments list. A column is read by its name. */
interface GradeReportRow {
  id: string;
  date: string;
  title: string;
  category: string;
  score: string;
  outOf: string;
  percent: string;
  note: string;
  d: string;
  word?: string;
  /** The row's number, 1, 2, 3 in the order the rows print. */
  n?: number;
  [column: string]: unknown;
}

/** One category's line of the summary. */
interface GradeReportCategoryLine {
  name?: string;
  weight: number;
  count: number;
  grade: string;
}

/** A row of the list's table: key, heading, width, and an alignment class. */
type GradeReportCol = [string, string, string | null, string];

/** The table's size: its type and its row height in px. */
interface GradeReportTier {
  key: string;
  rowPx: number;
  /** The height of a row that wraps onto two lines. */
  row2Px?: number;
}

/** Which columns a class shows, and what listPart measured for them. */
interface GradeReportShow {
  percent: boolean;
  byName: boolean;
  compact?: boolean;
  rowW?: number;
  hide?: Record<string, boolean> | null;
  word?: boolean;
  titleHead?: string;
  allRows?: boolean;
  numbers?: boolean;
  numPx?: number;
  /** Each fixed column's need in px, by tier key. */
  fit?: Record<string, Record<string, number>>;
  catPx?: number;
  titlePx?: number;
}

/** A table drawn in parts: its opening tag, its header row and each row. */
interface GradeReportParts {
  open: string;
  head: string;
  rows: string[];
}

/** A group of rows under one heading (a category, a month, a competency). */
interface GradeReportGroup {
  name: string;
  /** Empty, or unset for a month. */
  grade?: string;
  rows: GradeReportRow[];
  key?: string;
}

/** One row in print order, with its group. */
interface GradeReportEntry {
  r: GradeReportRow;
  /** The group's index. */
  g: number;
  /** The row's index in its group. */
  gi: number;
  name: string;
  grade?: string;
}

/** One row as _assemble lays it out: its HTML, its group and its height in rows. */
interface GradeReportItem {
  row: string;
  g: number;
  gi: number;
  name: string;
  grade?: string;
  u: number;
}

/** A Feedback Page card: one assessment's rubric and written feedback (ReportFeedback.forStudent). */
interface PrintFeedbackItem {
  id: string;
  title?: string;
  feedback?: unknown[];
  rubric: PrintFeedbackRubric | null;
  [field: string]: unknown;
}

/** The rubric table of a card. */
interface PrintFeedbackRubric {
  rows: unknown[];
  [field: string]: unknown;
}

/** An Observations or Term Comment card, after the assessments. */
interface PrintExtraCard {
  kind: string;
  rows: unknown[];
}

/** A card's measured parts for splitRows, in px. */
interface GradeReportCardParts {
  h: number;
  rows: number[];
  head: number;
  tail: number;
  contHead: number;
  foot: number;
}

/** A card (its height in px) or a card that may split. */
type GradeReportCard = number | GradeReportCardParts;

/** One piece of a split card. */
interface GradeReportPiece {
  i?: number;
  h?: number;
  from?: number;
  to?: number;
  part?: number;
  last?: boolean;
}

/** A card or piece set in a column. */
interface GradeReportPlaced extends GradeReportPiece {
  i: number;
  h: number;
}

/** A page-fit measure of a rubric card or an extra card: its parts, as a DOM rectangle and offsets. */
interface PrintMeasuredCard {
  box: DOMRect;
  tops: number[];
  bottom: number;
}

/** A student's mark on one competency of one piece of work (tagMarksByAssessment). */
interface PrintTagMark {
  assessmentId: string;
  score: number;
}

// ── teacher/rubric-print.js ──────────────────────────────────

/** One page layout of a rubric handout (LAYOUTS). */
interface RubricLayout {
  key: string;
  label: string;
  help: string;
  tile: string;
  tileHelp: string;
  orientation: string;
  /** The page margin in inches. */
  margin: number;
  cols: number;
  rows: number;
  pageWidth: number;
  pageHeight: number;
  fontPt: number;
  minPt: number;
}

/** One row of a rubric sheet: a criterion and the level chosen on it. */
interface RubricSheetRow {
  criterion: FvCriterion;
  level: number;
  mod: number;
  mixed: boolean;
  comment: string;
  beyond: string;
  codes: string[];
}

/** The overall level, or the score, a sheet shows. */
interface RubricOverall {
  value: number;
  text: string;
  word: string;
}

/** What every sheet shows (RubricPrint.sheetData). */
interface RubricSheetBase {
  cid: string;
  courseName: string;
  assessment: FvAssessment | null;
  student: FvStudent | null;
  studentName: string;
  date: string;
  status: string;
  scored: boolean;
  rows: RubricSheetRow[];
  overall: RubricOverall | null;
  description: string;
  feedback: string;
  /** The ticked checkboxes of an Advanced Rubric. */
  ticked: string[];
  blank?: boolean;
}

/** A sheet with a rubric grid: a teacher's rubric, a Tag Rubric or a General Rubric, completed or blank. */
interface RubricGradedSheet extends RubricSheetBase {
  rubric: FvRubric;
  scoreOnly?: false;
}

/** A score sheet, for points and Complete or Incomplete work: no grid. */
interface RubricScoreSheet extends RubricSheetBase {
  rubric: null;
  scoreOnly: true;
}

type RubricSheetData = RubricGradedSheet | RubricScoreSheet;

/** Where one student's completed rubric stands (printState). */
interface RubricPrintMark {
  kind: string;
  at: string | null;
}

/** What a job renders: its HTML, how many sheets, and on how many pages. */
interface RubricPages {
  html: string;
  sheets: number;
  pages: number;
}

/** Pages after measuring: how many sheets are cut off, and the text's scale. */
interface RubricStaged extends RubricPages {
  overflowing: number;
  scale: number;
}

/** A choice in a Print Box menu. */
interface PrintMenuItem {
  value: string;
  label: string;
}

/** What opens the dialog (RubricPrint.open). */
interface RubricOpenOpts {
  rubricId?: string | null;
  mode?: string;
  blankOnly?: boolean;
  studentId?: string;
}

/** One student's print as setRubricPrints records it, or its absence. */
interface RubricPrintRecord {
  sid: string;
  hash: string | null;
  at?: string;
}
