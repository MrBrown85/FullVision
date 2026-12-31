// Shapes for the feedback shown on a piece of work.

/** One line of the feedback shown on a piece. */
export interface FeedbackRow {
  name: string;
  text: string;
  lv: number;
  comment: string;
  beyond: string;
}
