// Shapes shared by teacher/student-overview.ts and the files beside it (batch L1-18).

/** An event target that may be an element: what a delegated handler sees. */
export interface ClosestTarget extends EventTarget {
  closest?: (selector: string) => Element | null;
}

/** An event read for its target (and where the pointer came from). */
export interface ClosestEvent {
  target: ClosestTarget | null | undefined;
  relatedTarget?: ClosestTarget | null;
}

/** One piece of work behind a day on the Over the Year line. */
export interface OverviewPiece {
  id: string;
  title: string;
  text: string;
  secs?: string[];
}

/** One day on the Over the Year line. */
export interface OverviewPoint {
  day: string;
  value: number;
  text: string;
  word?: string;
  lv?: number;
  label: string;
  pieces: OverviewPiece[];
}

/** The picture page-student.js hands lineHtml. */
export interface OverviewPicture {
  mode: string;
  today: string;
  points: OverviewPoint[];
  proj: { value: number | null | undefined; label: string } | null;
  levelNames: Record<number, string>;
  bands: ReadonlyArray<{ min: number; label: string }>;
}

/** The y scale: its range and the lines drawn on it. */
export interface OverviewScale {
  lo: number;
  hi: number;
  lines: Array<{ value: number; label: string }>;
}

/** One line of the feedback shown on a piece. */
export interface FeedbackRow {
  name: string;
  text: string;
  lv: number;
  comment: string;
  beyond: string;
}
