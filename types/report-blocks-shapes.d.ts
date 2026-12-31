// Shapes for shared/report-blocks.ts (the report's blocks), written so that file passes
// `tsc --strict`. Students, assessments, sections, tags and scores are the shapes in
// data-shapes.d.ts; these are what the blocks pass between their own functions, and what
// a report asks of a block. No running code reads this file.

/** A scored piece of work on a competency: its highest mark, or its whole mark. */
interface ReportWork {
  a: FvAssessment;
  score: number;
  /** The piece's date. */
  d?: string;
  ownPct?: number | null;
  /** The text the piece prints in place of a mark. */
  text?: string;
}
