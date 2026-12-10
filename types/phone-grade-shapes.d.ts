// Shapes for teacher-mobile/tab-grade.js (the phone's Grade tab), written so that file passes
// `tsc --strict`. They list the fields the tab reads and writes; the shared client shapes
// (FvAssessment, FvStudent, FvScoreEntry, FvRubric) are in data-shapes.d.ts. Where the tab
// passes an object on to code that is not typed yet, the object keeps an index signature.
// No running code reads this file.

/** A group (a pair or a larger group) a piece of work is done in: shared/collab.js's group, as the tab reads it. */
interface PhoneCollabGroup {
  kind: string;
  index: number;
  [field: string]: any;
}

/** The group a card stands for: its members' ids, and the link that makes them one card. */
interface PhoneGroupView {
  group: PhoneCollabGroup;
  members: string[];
  linked: any;
  /** Read by the card's title (_renderStudentCard); _allUnits never sets it, so it reads as undefined. */
  label?: string;
}

/** One card on the grader's strip: a student, or a group shown once under its first member. */
interface PhoneGradeUnit {
  st: FvStudent;
  label: string;
  thumb?: string;
  view?: PhoneGroupView;
  separateFrom?: any;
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
  [field: string]: any;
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
}

/** A level and ± as a criterion or competency row shows them. */
interface PhoneLevelState {
  level: number;
  mod: number;
  mixed: boolean;
}

/** A rubric criterion. */
interface PhoneCriterion {
  id: string;
  name?: string;
  [field: string]: any;
}

/** A criterion found in an assessment's own rubric (_findCriterion). */
interface PhoneFoundCriterion {
  assessment: FvAssessment | null;
  rubric: FvRubric;
  crit: PhoneCriterion;
}

/** One criterion key's entries before a change, for Undo. */
interface PhoneUndoStep {
  tid: string;
  prev: FvScoreEntry[];
}

/** One change Undo puts back: a competency's earlier entries, or (multi) a criterion's, one set per key it wrote. */
interface PhoneUndoEntry {
  cid: string;
  sid: string;
  aid: string;
  tid?: string;
  prev?: FvScoreEntry[];
  multi?: PhoneUndoStep[];
}

/** What Full Screen scores while the paper is read: one criterion or competency row. */
interface PhoneReaderItem {
  kind: 'crit' | 'tag';
  id: string;
  name: string;
  value: number;
  mod: number;
  level: number;
}

/** What GraderWork.returnArea says of the bar for a card (teacher-mobile/grade-look.js reads it too). */
interface PhoneReturnArea {
  kind: string;
  revise?: any;
  [field: string]: any;
}

/** The bar's two halves, and the For Revision button ahead of them. */
interface PhoneBarParts {
  state: string;
  act: string;
  lead?: string;
}

/** What Grader.returnForRevision and Grader.cancelRevision answer. */
interface PhoneRevisionReply {
  result?: string;
  [field: string]: any;
}

/** How a grading screen is opened (renderSwiper's `opts`). */
interface PhoneSwiperOpts {
  keep?: boolean;
  pinned?: string[];
  student?: string;
  aids?: string[];
  kinds?: string[];
  only?: string;
  ids?: string[];
}

/** The assessment fields the Factor line reads (factoredPoints). */
interface PhoneFactorSource {
  scoreMode?: string;
  weight?: number | string;
}

/** Scores by student id. */
type PhoneScoreMap = Record<string, FvScoreEntry[]>;
