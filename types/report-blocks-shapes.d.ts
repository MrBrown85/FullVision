// Shapes for a report's blocks: what they pass between their own functions, and what a report asks of one. Students,
// assessments, sections, tags and scores are in data-shapes.d.ts. Types only: nothing here runs.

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
