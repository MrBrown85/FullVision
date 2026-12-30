// Shapes shared by teacher/student-overview.ts and the files beside it (batch L1-18).

/** One piece of work behind a day on the Over the Year line. */
export interface OverviewPiece {
  id: string;
  title: string;
  text: string;
  secs?: string[];
}

/** One line of the feedback shown on a piece. */
export interface FeedbackRow {
  name: string;
  text: string;
  lv: number;
  comment: string;
  beyond: string;
}
