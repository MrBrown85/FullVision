// Shapes shared by teacher/student-overview.ts and the files beside it (batch L1-18).

/** One line of the feedback shown on a piece. */
export interface FeedbackRow {
  name: string;
  text: string;
  lv: number;
  comment: string;
  beyond: string;
}
