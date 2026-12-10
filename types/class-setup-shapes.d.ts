// What teacher/cm-terms.js, grading-setup-copy.js, rubric-library.js and cm-edit-actions.js hold, for the type check.
// Types only: nothing here runs.

/* ── Reporting Terms (teacher/cm-terms.js) ── */

/** One term row in the editor. A row typed in by hand has no number until it is saved. */
interface CtTerm {
  ordinal?: number;
  label: string;
  starts_on: string;
  ends_on: string;
}

/** What Edit Dates holds for one class while it is open. */
interface CtTermState {
  rows: CtTerm[];
  /** 'full', 's1' or 's2'. */
  span: string;
  dirty: boolean;
}

/** The first problem in the rows as shown: which row, which field, and what to say. */
interface CtProblem {
  idx: number;
  field: string;
  text: string;
}

/** One set of the teacher's own dates another class has, and the other classes that share it. */
interface CtOwnSet {
  cid: string;
  terms: CtTerm[];
  also: string[];
}

/** What the New Class wizard hands CmTerms for the class being made (teacher/cm-terms-start.js). */
interface CtDraft {
  key: string;
  active: () => boolean;
  saved: () => CtTerm[];
  redraw: () => void;
  changed: () => void;
  opening: (isNew?: boolean) => void;
  restore: () => void;
  currentLabel: () => string;
}

/** What DashClassManager hands CmTerms through configure(). */
interface CtHost {
  selectedCourse: () => string | null;
  renderClassManager: () => void;
}

/** A term after normalizeTermOrdinals has numbered it. */
interface CtTermNumbered extends CtTerm {
  ordinal: number;
}
