// Shapes for teacher/class-results.js, written so that file passes `tsc --strict`. Types only; no running code reads this.

/** What the page in view says the panel's buttons do (ClassResults.setPage), plus `from`, the element that opened it. */
interface ClassResultsOpts {
  grade?: (aid: string) => void;
  onChange?: () => void;
  markBlank?: (aid: string, status: string, sids: string[]) => void;
  beforeOpen?: () => void;
  from?: HTMLElement | null;
}

/** A picked grid cell, band, slice or window: the students it holds. */
interface ClassResultsSel {
  key: string;
  title: string;
  ids: string[];
}

/** One observation linked to an assessment (assessmentObservations). */
interface ClassResultsObs {
  id: string;
  studentId: string | undefined;
  text: string;
  sentiment: string | null;
  date: string;
}

/** The same assessment in another of the teacher's classes (otherClassesResults). */
interface ClassResultsOther {
  cid: string;
  className: string;
  text: string;
  pct: number;
}

/** One line of a view menu (Results by…, Score Spread as…). */
interface ClassResultsMenuItem {
  value: string;
  label: string;
  on: boolean;
}

/** One point on the Earlier in the Category trend. */
interface ClassResultsTrendPoint {
  name: string;
  title: string;
  text: string;
  pct: number;
  now?: boolean;
}

/** The panel's state while it is open. */
interface ClassResultsState {
  cid: string;
  aid: string;
  opts: ClassResultsOpts;
  from: HTMLElement | null;
  sel: ClassResultsSel | null;
  view: string | null;
  chart: string | null;
  showAll: string | null;
  showWithout: boolean;
  showDone: boolean;
  drawn?: string;
}
