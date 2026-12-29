// Shapes for teacher-mobile/tab-grade.ts (the phone's Grade tab), written so that file passes
// `tsc --strict`. They list the fields the tab reads and writes; the shared client shapes
// (FvAssessment, FvStudent, FvScoreEntry, FvRubric) are in data-shapes.d.ts. Where the tab
// passes an object on to code that is not typed yet, the object keeps an index signature.
// No running code reads this file.

/** The group a card stands for: everyone in it, and those still graded with it, whose mark the card is. */
interface PhoneGroupView {
  members: readonly import('../data-api/ids.ts').StudentId[];
  linked: readonly import('../data-api/ids.ts').StudentId[];
}

/** One card on the grader's strip: a student, or a group shown once under the member its mark is read from. */
interface PhoneGradeUnit {
  st: import('../data-api/students.ts').Student;
  label: string;
  view?: PhoneGroupView;
  /** In a group, but graded on their own. */
  separateFrom?: import('../data-api/groupRows.ts').GroupOf | null;
}

/** A row of the To Return list: an assessment with drafts, and the ids of the students waiting. */
interface PhoneToReturnRow {
  a: FvAssessment;
  waiting: string[];
}

/** The filter sheet's state, per class (`gb-grade-filters-<cid>`). */
interface PhoneFilterState {
  category: string[];
  module: string[];
  dateRange: string;
  gradedStatus: string;
}

/** A field of PhoneFilterState: the `data-kind` of a chip. */
type PhoneFilterKind = keyof PhoneFilterState;

/** What the list's filters are checked against: the class, and the oldest date Recent keeps. */
interface PhoneListContext {
  cid: string;
  recentCutoff?: Date | null;
  students: FvStudent[];
  allScores: Record<string, FvScoreEntry[]>;
  dateCutoffs: Record<string, Date>;
  term: PhoneReportingTerm | null;
}

/** One chip of the filter sheet's Category or Module group. */
interface PhoneFilterOption {
  id: string;
  name: string;
}

/** A reporting term, as the filter sheet lists it. */
interface PhoneReportingTerm {
  ordinal: number;
  label: string;
  starts_on: string;
  ends_on: string;
}

/** A level and ± as a criterion or competency row shows them. */
interface PhoneLevelState {
  level: number;
  mod: number;
  mixed: boolean;
}

/** One mark in the Full Screen reader's list: a criterion's or a competency's. */
interface PhoneReaderItem {
  kind: 'crit' | 'tag';
  id: string;
  name: string | undefined;
  value: number;
  mod: number;
  level: number;
}

/** The bar's two halves, and the For Revision button ahead of them. */
interface PhoneBarParts {
  state: string;
  act: string;
  lead?: string;
}

/** How a grading screen is opened (renderSwiper's `opts`). */
interface PhoneSwiperOpts {
  keep?: boolean;
  pinned?: (string | null)[] | null;
  student?: string;
  aids?: string[];
  kinds?: string[];
  only?: string | null;
  ids?: string[];
}

/** Scores by student id. */
type PhoneScoreMap = Record<string, FvScoreEntry[]>;
