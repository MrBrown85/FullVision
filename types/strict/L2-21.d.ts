// Shapes shared by the teacher/assign-crud.js and teacher/assign-form*.js files labelled in strict batch L2-21. Types only.
import type { ScrollTarget } from './L0-06.js';

/** The ids a copied rubric's criteria and checkboxes came from, by the copy's own ids (assign-past.js). */
export interface L221CopiedFrom {
  criteria: Record<string, string>;
  checks: Record<string, string>;
}

/** A rubric held for the form, unsaved: it says when it is a copy and where its parts came from. */
export interface L221HeldRubric extends FvRubric {
  _copiedFrom?: L221CopiedFrom;
  _heldCopy?: boolean;
}

/** The scores to move onto a saved copy of a rubric, original id to saved id (assign-crud.js _scoreMoveMaps). */
export interface L221ScoreMove {
  aid: string;
  rubricId: string;
  criteria: Record<string, string>;
  checks: Record<string, string>;
}

/** What saveRubrics answers with: the ids the server gave, and the rubrics as stored. */
export interface L221SaveRubricsResult {
  idMap?: Record<string, string>;
  rubrics?: FvRubric[];
}

/** The Blank Rubric editor's state as the form keeps it in pageState._blank (assign-blank-rubric.js _blankState). */
export type L221Blank = import('./L2-20.js').BlankCard;

/** A typing event on one of the form's fields; the Max Points quick pick sends one with only a target. */
export interface L221FieldEvent {
  target: HTMLInputElement;
  type?: string;
}

/** The page's state as the assessment form files read it: the rubric held for the form, the editor's state, the form's start and Student Work are typed. */
export type L221PageState = Omit<
  AssignPageState,
  '_pendingFormRubric' | '_scoreMoveAfterSave' | '_blank' | '_formStart' | '_formRes' | '_formWork'
> & {
  _pendingFormRubric: L221HeldRubric | null;
  _scoreMoveAfterSave: L221ScoreMove | null;
  _blank: L221Blank | null;
  _formStart: AssignFormStart | null;
  _formRes: AssignFormRes | null;
  _formWork: Record<string, unknown> | null;
  _formEach: unknown;
};

/** What teacher/assign-crud.js is handed by PageAssignments (configure). */
export interface L221CrudHandover {
  _blankWritten: () => boolean;
  _formChanges: () => string[];
  _hideAfTip: () => void;
  _markFormStart: () => void;
  _refreshCountsToward: () => void;
  _refreshUntaggedNote: () => void;
  _syncCodes: () => void;
  pageState: AssignPageState;
  renderAssessForm: (cid: string, assess?: FvAssessment | null) => string;
  _resetCollabState: () => void;
  _studentPageOn: (cid: string) => boolean;
  renderCollabPanel: () => void;
}

/** The counts a card's data-has attribute is made from (assign-crud.js _cardHas). */
export interface L221CardCounts {
  submitted: number;
  tograde: number;
  drafts: number;
  notin: number;
}

/** What teacher/assign-form-checks.js is handed by PageAssignments (configure). */
export interface L221ChecksHandover {
  _formResSnapshot: () => string;
  _hideAfTip: () => void;
  _refreshDueHint: () => void;
  _refreshFormWorkCard: (focusSel?: string) => void;
  _refreshWorkPeek: () => void;
  pageState: AssignPageState;
  _compPickerOpen: () => boolean;
  _syncCodes: () => void;
  cancelAssessForm: (then?: () => void) => void;
  updateSectionBadge: (secId: string) => void;
}

/** What teacher/assign-form-helpers.js is handed by PageAssignments (configure). */
export interface L221HelpersHandover {
  pageState: AssignPageState;
  _blankWritten: () => boolean;
  _formAssessWeight: () => number;
  _syncCodes: () => void;
}

/** What teacher/assign-form-rubric.js is handed by PageAssignments (configure). */
export interface L221RubricHandover {
  pageState: AssignPageState;
  _blankCardHtml: (cid: string, inPlace: boolean) => string;
  _blankPickerKey: (e: import('./L2-20.js').BlankKeyEvent) => void;
  _blankRender: (focusSel?: string) => void;
  _blankSizeCells: () => void;
  _blankState: (draft: import('./L1-12.js').RubricEditorDraft, touched: boolean) => L221Blank;
  _blankWritten: () => boolean;
  _copyCardHtml: (cid: string) => string;
  _copyLoad: () => void;
  _copySources: (cid: string) => { id: string }[];
  _copyUse: () => void;
  _lastUsedRubric: (cid: string) => FvRubric | null;
  _newBlankDraft: () => import('./L1-12.js').RubricEditorDraft;
  _scrollIntoViewIfNeeded: (el: ScrollTarget | null, opts: ScrollIntoViewOptions, soon?: boolean) => void;
  _useRubricInForm: (rid: string, confirmed?: boolean) => void;
  rubricsListCount: (cid: string) => number;
}

/** What teacher/assign-form.js is handed by PageAssignments (configure), in two calls: this is the first, everything but L221FormHandoverB. */
export interface L221FormHandoverA {
  pageState: AssignPageState;
  _compPickerHtml: (
    cid: string,
    assess: FvAssessment | null | undefined,
    sections: FvSection[],
    compGroups: FvCompetencyGroup[],
  ) => string;
  _compView: () => string;
  _dueBeforeAssigned: (assigned: string, due: string) => boolean;
  _formModeOf: (a: FvAssessment, cid?: string) => string;
  _formResFor: (cid: string, assess: { id: string } | null | undefined) => AssignFormRes;
  _formResHtml: () => string;
  _formResOffered: (cid: string) => boolean;
  _formWorkCardHtml: (cid: string) => string;
  _formWorkFor: (cid: string, assess: FvAssessment | null | undefined) => Record<string, unknown>;
  _formWorkOffered: (cid: string) => boolean;
  _getAssessmentCategoryId: (assessment: FvAssessment | null | undefined) => string;
  _getSortedCategories: (cid: string) => FvCategory[];
  _lastScoreMode: (cid: string) => string | null;
  _scoredStudentCount: (cid: string, aid: string) => number;
  _storedScoreMode: (mode: string) => string;
  _studentPageOn: (cid: string) => boolean;
  _untaggedNote: (cid: string, hasTags: boolean) => string;
  _afGroupBox: (secs: FvSection[], name: string) => string;
}

/** One of the form's scoring cards (assign-form-helpers.js SCORE_MODE_CARDS). */
export interface L221ModeCard {
  mode: string;
  label: string;
  icon: string;
}

/** The second call to teacher/assign-form.js's configure: the collaboration setting and the fixed words. */
export interface L221FormHandoverB {
  AC: AssignCollabSetting;
  COMPETENCIES_NEED_TAG_HINT: string;
  DUE_BEFORE_ASSIGNED_HINT: string;
  SCORE_MODE_CARDS: L221ModeCard[];
}
