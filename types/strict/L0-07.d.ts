// Shapes shared by the teacher/ files of strict-label batch L0-07.

/** The grader's work state as teacher/grader-divider.js reads it: GvWork (types/batch22-shapes.d.ts) holds `widths` and `place` as unknown; the divider keeps the dragged width of each place, and which place it is. */
export interface L007DivWork extends GvWork {
  widths: Record<string, number | null>;
  place: 'beside' | 'over';
}

/** The grader dialog with what the divider keeps on it. */
export interface L007DivDialog extends GvDialog {
  _graderWork?: L007DivWork;
  _placeDrawn?: string;
  _placeBound?: boolean;
}

/** The rubric's edge handle with the divider's flags. */
export interface L007DivHandle extends HTMLElement {
  _divider?: boolean;
  _again?: ReturnType<typeof setTimeout> | null;
  _dragged?: boolean;
  _tapped?: boolean;
}

/** The rubric column, with the flag that says its size is watched. */
export interface L007DivCol extends HTMLElement {
  _fitWatched?: boolean;
}

/** A drag of the handle in progress. */
export interface L007DivDrag {
  x: number;
  from: number;
  moved: boolean;
  w: number;
  touch: boolean;
}

/** The grader on a piece whose rows split, as teacher/grader-group-rows-act.js (_ctx) hands it to the row actions and Back to Group Grade. */
export interface L007RowCtx {
  g: GraderState;
  cid: string;
  a: FvAssessment;
  view: unknown;
}

/** What Back to Group Grade reads of a member's held mark on one row (grader-group-rows-back.js _held). */
export interface L007RowHeld {
  entry: Record<string, unknown> | null;
  ticks: string[];
}

/** The grader's scroll box with what the Hand keeps on it between events (teacher/grader-pan.js). */
export interface L007PanScroll extends HTMLElement {
  _zoomAt?: { x: number; y: number } | null;
  _zoomAtTimer?: ReturnType<typeof setTimeout>;
  _stepWait?: number;
}

/** Two fingers down on the work: where they began and the pane's scroll then. */
export interface L007PanTwo {
  scroll: L007PanScroll;
  wait: number;
  mid: { x: number; y: number; d: number };
  dist: number;
  left: number;
  top: number;
  frame?: number;
}
