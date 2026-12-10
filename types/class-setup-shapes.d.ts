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

/* ── Copy Grading Setup (teacher/grading-setup-copy.js) ── */

/** What one category in the new list would be, and what it was in the target (null when it is new). */
interface CgPlanRow {
  id: string | null;
  name: string;
  weight: number;
  calcMode: string;
  displayOrder: number;
  before: CgBefore | null;
}

/** A category as the target has it now. */
interface CgBefore {
  name?: string;
  weight: number;
  calcMode: string;
  order: number;
}

/** A plan row for a category the target already has. */
interface CgKeptRow extends CgPlanRow {
  before: CgBefore;
}

/** A category the source does not have: it goes, and its assessments move. */
interface CgRemoved {
  id: string;
  name: string;
  count: number;
}

/** What the source's categories would do in the target. Nothing is saved. */
interface CgCatPlan {
  available: boolean;
  rows: CgPlanRow[];
  removed: CgRemoved[];
  uncategorized: number;
  lines: string[];
  same: boolean;
  /** The target's list this plan was worked out from. */
  opened: { id: string; name?: string; weight: unknown; displayOrder: number; calcMode: string }[];
}

/** One ticked group of the copy and the lines it would show. */
interface CgChange {
  key: string;
  label: string;
  lines: string[];
}

/** What copying the setup into one class would do. Nothing is saved. */
interface CgPlan {
  srcCid: string;
  dstCid: string;
  dstName: string;
  changes: CgChange[];
  same: string[];
  skipped: string[];
  categories?: CgCatPlan;
  scale?: CalcScale;
  scaleBefore?: CalcScale;
  endedNote?: string;
  categoriesNotCopied?: string;
}

/** What a plan step calls to record a group's lines (none means already the same). */
type CgAdd = (key: string, lines: string[]) => void;

/** One row of a category list as saved: a row without an id is new. */
interface CgSaveRow {
  id: string | null;
  name: string;
  weight: number;
  calcMode?: string;
}

/** Where each removed category's work goes, by row number; `uncategorized` is where work with no category goes. */
type CgMoves = Record<string, number | string | null>;

/** Which class the categories were copied from, and whether other groups were copied too. */
interface CgCopyNote {
  from: string;
  rest: boolean;
}

/* ── Class Settings edit actions (teacher/cm-edit-actions.js) ── */

/** One category row in the Class Settings form, in the server's spelling. A new row has no id yet; `key` marks one in a list sent with no answer. */
interface CeCatRow {
  id: string | null;
  name: string;
  weight: number;
  display_order: number;
  calc_mode?: string;
  key?: string;
}

/** A category list row as the cache or the server gives it, in either spelling. */
interface CeCatLoose {
  id?: string | null;
  name?: string;
  weight?: unknown;
  displayOrder?: number | null;
  display_order?: number | null;
  calcMode?: string;
  calc_mode?: string;
}

/** The one line shown above the categories, and what it is about. */
interface CeNotice {
  kind: string;
  on?: string | null;
  from?: string;
  rest?: boolean;
}

/** What the form holds for one class's categories while Class Settings is open. */
interface CeCatState {
  rows: CeCatRow[];
  loaded: boolean;
  loading: Promise<unknown> | null;
  /** The list as the server gave it or last took it. */
  opened?: CeCatRow[];
  dirty?: boolean;
  keeping?: boolean;
  notice?: CeNotice | null;
  /** What the teacher had typed when the list turned out to have changed elsewhere. */
  typed?: CeCatRow[] | null;
  /** A list sent whose answer never came. */
  tried?: { rows: CeCatRow[]; snap: CeCatRow[] } | null;
  moving?: { idx: number } | null;
  /** Assessment id → the category it moves to when Save is pressed. */
  moves?: Record<string, string>;
  saving?: Promise<unknown>;
  followServer?: boolean;
}

/** What this device keeps for a class's categories while a save has not been made (getCategoryDraft). */
interface CeDraft {
  rows?: CeCatRow[];
  opened?: CeCatRow[];
  tried?: CeCatRow[];
  typed?: CeCatRow[];
  note?: { why: string; from?: string; rest?: boolean };
}

/** What a grading change would do to the class, as the confirm says it (previewCalcMethodChange and its kin). */
interface CePreview {
  changed: number;
  total: number;
  example?: { name: string; before: unknown; after: unknown } | null;
}

/** DashClassManager's document listener helper. */
type CeAddListener = (
  type: string,
  handler: (e: any) => void,
  options?: boolean | AddEventListenerOptions | undefined,
) => void;

/* ── Rubric Library (teacher/rubric-library.js) ── */

/** One criterion in a copy plan: the competencies that matched in the target class and the labels left off. */
interface RlPlanCriterion {
  name?: string;
  matched: string[];
  dropped: string[];
}

/** What copying a rubric into one class would do. Nothing is saved. */
interface RlPlan {
  dstCid: string;
  dstName: string;
  name: string;
  collision: boolean;
  criteria: RlPlanCriterion[];
  matchedCount: number;
  tagCount: number;
  mostlyDropped: boolean;
}

/** A criterion as the compare step reads it: levels and weights may be blank strings as well as numbers. */
interface RlCritLoose {
  name?: string;
  levels?: Record<string, string>;
  levelValues?: Record<string, number | string> | null;
  weight?: number | string;
  checks?: FvRubricCheck[];
  comments?: { level: number; text: string }[];
  gradeIndividually?: boolean;
}

/** Another class's copy of a rubric. */
interface RlCopy {
  cid: string;
  rubricId: string;
  className: string;
}

/** A criterion the edit removes from a copy, and how many students have scores on it. */
interface RlRemoval {
  id: string;
  name?: string;
  students: number;
  index: number;
}

/** A rubric copy being changed: its criteria are always a list. */
type RlNext = FvRubric & { criteria: FvCriterion[] };

/** What carrying an edit onto one copy would do. */
interface RlLinkedPlan {
  changed: boolean;
  next: RlNext;
  lines: string[];
  removals: RlRemoval[];
  skipped: string[];
}

/** One class's copy of a rubric, with what Update the Other Classes would change. */
interface RlLinkedRow extends RlLinkedPlan {
  copy: RlCopy;
  original: FvRubric;
}
