// Shapes shared by the teacher/assign-*.js files labelled in strict batch L1-11. Types only.

/** What teacher/assign-competency-picker.ts is handed on every call (configure). */
export interface L111CompPickerHandover {
  activeCourse: string;
  onTagChange: (cb: HTMLInputElement, section: string | undefined) => void;
  _hideAfTip: () => void;
  _refreshCompHint: () => void;
  _rubricTagIds: (rubric: FvRubric | null | undefined) => string[];
  _formChosenRubric: () => FvRubric | null | undefined;
  _renderRubricView: () => void;
  _renderTagRubric: () => void;
  _afSecTagIds: (secs: FvSection[] | null | undefined) => string;
  _afGroupBox: (secs: FvSection[], name: string) => string;
}

/** A Ministry group's row in the competency picker's Codes view. */
export interface L111CompRow {
  name: string | undefined;
  color: string | null | undefined;
  subject: string | null;
  secs: FvSection[];
}

/** An event whose target is a form field and whose current target is an element (the picker's key and input events). */
export type L111Event<E extends Event = Event> = E & { target: HTMLInputElement; currentTarget: HTMLElement };

/** One button of the form's small dialog (assign-crud.js _formDialog). */
export interface L111DialogButton {
  label: string;
  style?: string;
  disabled?: boolean;
  run?: () => void;
}

/** What teacher/assign-copy-class.ts is handed by PageAssignments (configure). */
export interface L111CopyClassHandover {
  _blankState: (draft: import('./L1-12.js').RubricEditorDraft, touched: boolean) => L111BlankState;
  _focusRubricCard: (action: string) => void;
  _renderRubricView: () => void;
  _rubricCodes: (cid: string, rubric: FvRubric) => string[];
  onRubricSelect: (rubricId: string) => void;
  openStart: (name: string) => void;
  pageState: AssignPageState;
  _askBeforeScoredChange: (what: string, go: () => void, nextMode?: string) => void;
  _formDialog: (title: string, message: string, buttons: L111DialogButton[]) => void;
  _holdFormRubric: (held: FvRubric) => void;
  _pastClassName: (id: string) => string;
  _scoredStudentCount: (cid: string, aid: string) => number;
  editRubricCopyForForm: (rid: string) => void;
  editRubricUI: (rid: string) => void;
}

/** The rubric editor's state, as the form keeps it in pageState._blank (assign-blank-rubric.js _blankState). */
export type L111BlankState = import('./L2-20.js').BlankCard;

/** The page's state as assign-copy-class.js reads it: the Copy From Another Class card (it also holds `loading`), the editor's state and the rubric made on the form are typed. */
export type L111CopyPageState = Omit<AssignPageState, '_copy' | '_blank' | '_pendingFormRubric'> & {
  _copy: { from: string | null; selected: string | null; focusFrom?: boolean; loading?: boolean };
  _blank: L111BlankState | null;
  _pendingFormRubric: import('./L1-12.js').RubricEditorDraft | null;
};

/** What teacher/assign-revisions.ts is handed by PageAssignments (configure). */
export interface L111RevisionsHandover {
  _criterionState: (cid: string, sid: string, aid: string, crit: FvCriterion) => GraderTagState;
  _refreshGraderChrome: () => void;
  _scoreTagObjs: (cid: string, a: FvAssessment) => GraderTagObj[];
  _tagState: (cid: string, sid: string, aid: string, tagId: string) => GraderTagState;
  _workStudent: (cid: string, sid: string | null | undefined) => FvStudent | null;
  pageState: GraderPageState;
  render: () => void;
}

/** One criterion's (or competency's) level on the first version and now, for Before and After (assign-revisions.js _revisionLevelRows). */
export interface L111LevelRow {
  id: string;
  name: string;
  before: string;
  after: string;
}

/** A cell of the gradebook as assessmentCellValue answers: a level, a text, or none. */
export interface L111Cell {
  kind: string;
  value?: number;
  text?: string;
}

/** The rubric on the editor: it also says when it was made for the assessment form and when it is new (assign-rubric-criteria.js saveRubricEdit). */
export interface L111EditingRubric extends FvRubric {
  _forForm?: boolean;
  _isNew?: boolean;
}

/** The page's state as assign-rubric-criteria.js reads it: the rubric on the editor, its start and the blank rubric's host are typed. */
export type L111CriteriaPageState = Omit<AssignPageState, '_blank' | '_editingRubric' | '_rubricBefore'> & {
  _blank: { host?: string; [field: string]: unknown } | null;
  _editingRubric: L111EditingRubric | null;
  _rubricBefore: FvRubric | null;
};

/** What teacher/assign-rubric-criteria.ts is handed by PageAssignments (configure). */
export interface L111CriteriaHandover {
  _cancelBlank: () => void;
  _holdFormRubric: (held: FvRubric) => void;
  _syncCodes: () => void;
  onRubricSelect: (rubricId: string) => void;
  openStart: (name: string) => void;
  pageState: AssignPageState;
  render: () => void;
}
