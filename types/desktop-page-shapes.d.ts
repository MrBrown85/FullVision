// Shapes for the desktop pages teacher/page-assignments.ts, teacher/page-student.ts and
// teacher/page-gradebook.ts, written so those files pass `tsc --strict`. They list what each
// page holds in its state object and the few helper shapes its handlers share. The shared
// client shapes (FvCourse, FvStudent, FvAssessment, FvScoreEntry, FvRubric) are in
// data-shapes.d.ts. A field only this page assigns (and never reads) is `unknown`.
// No running code reads this file.

/** A document listener the Assignments page added, so destroy() can remove it. */
interface AssignPageListener {
  type: string;
  handler: (e: any) => void;
  options?: boolean | AddEventListenerOptions;
}

/** What the Assignments page holds while it is open (teacher/page-assignments.ts's `pageState`). */
/** The Assignments page's way to listen on the document: what its pieces' listen(add) calls. */
type AssignDocListen = <K extends keyof DocumentEventMap>(
  type: K,
  handler: (e: DocumentEventMap[K]) => void,
  options?: boolean,
) => void;

interface AssignPageState {
  _listeners: AssignPageListener[];
  activeCourse: string;
  openAssessIds: Set<string>;
  focusStudentParam: string | null;
  focusStudentId: string | null;
  _allExpanded: boolean;
  _collapsedIds: Set<string>;
  filterCategories: string[];
  assessSearch: string;
  showUngraded: boolean;
  _toReturnOnly: boolean;
  _toReturnTotal: number;
  rubricViewStates: Record<string, boolean | undefined>;
  _showingNewForm: boolean;
  _editingAssessId: string | null;
  /** The open form's Grade Individually ticks (teacher/assign-form-each.ts). */
  _formEach?: import('../teacher/assign-form-each.ts').AssignEachState | null;
  collapsedModules: Record<string, boolean>;
  _filterClosedModules: Record<string, boolean>;
  _dragAssessId: string | null;
  _dragModuleId: string | null;
  _dragSid: string | null;
  _dragFromGroup: unknown;
  _mergeTargetId: string | null;
  _mergeHoverTimer: ReturnType<typeof setTimeout> | null;
  _mergeAnimating: boolean;
  _searchTimer: ReturnType<typeof setTimeout> | null;
  newCollaboration: string;
  collabExcluded: Set<string>;
  collabPairs: string[][];
  collabGroups: string[][];
  collabGroupCount: number;
  _editingRubric: import('./strict/L1-12.js').RubricEditorDraft | null;
  _pendingFormRubric: (AssignHeldRubric & import('./strict/L2-21.js').L221HeldRubric) | null;
  _scoreMoveAfterSave: import('./strict/L2-21.js').L221ScoreMove | null;
  _rubricDirty: boolean;
  _rubricBefore: FvRubric | null;
  _rubricScored: Record<string, number>;
  _rubricAutoTags: string[];
  _commentPopoverState: { cid: string; sid: string; aid: string } | null;
  _kbFocusEl: HTMLElement | null;
  _statusDebounce: Record<string, ReturnType<typeof setTimeout>>;
  _chipTipSource: HTMLElement | null;
  _nameTipTimer: ReturnType<typeof setTimeout> | null;
  _afTipSource: HTMLElement | null;
  _afCoreLoading: unknown;
  _afIcanSeq: number;
  _afHoverTimer: ReturnType<typeof setTimeout> | null;
  _keepingForm: boolean;
  _formWork: Record<string, unknown> | null;
  _formSeedDue: string;
  _formRes: AssignFormRes | null;
  _categoryTried: boolean;
  _formStart: AssignFormStart | null;
  _startOpen: string | null;
  _choose: { query: string; selected: string | null; focusSearch?: boolean };
  _copy: { from: string | null; selected: string | null; focusFrom?: boolean };
  _blank: import('./strict/L2-20.js').BlankCard | null;
  _formBlank: import('./strict/L1-12.js').RubricEditorBlank | null;
  _crRefreshQueued: boolean;
  _fillUndoOpen: boolean;
  _groupStripOff: boolean;
  _commentCapture: ReturnType<typeof ObsCapture.create> | null;
  _commentEditId: string | null;
  _lastTouch: number;
  _grader: unknown;
  _pageBehind: boolean;
  _drawnReturns: Record<string, string> | null;
}

/** The assessment the New Assessment form builds, before it is saved (saveNewAssess). */
interface AssignNewAssessment extends FvAssessment {
  id: string;
  title: string;
  dateAssigned: string;
  type: string;
  notes: string;
  created: string;
}

/** A DOM event whose target is known to be an element (a delegated handler on the document). */
type FvDomEvent<E extends Event = Event> = E & { target: HTMLElement };

/** A control a delegated handler finds with closest('[data-action]'): its data-* values are strings (the handler reads only those the markup sets), and it may be an input or a select. */
type FvActionEl = HTMLInputElement & { dataset: Record<string, string> };

// ── page-gradebook ──

/** A grading category (an entry of getCategories). */
interface FvCategory {
  id: string;
  name?: string;
  displayOrder?: number;
  weight?: number;
}

/** A question a student asked that waits for an answer (getQuestionsWaiting). */
type FvQuestionRow = B20ReflectionRow;

/** A proficiency level used as the key of PROF_COLORS, PROF_TINT and PROF_LABELS (0 is none). */
type ProfLevel = 0 | 1 | 2 | 3 | 4;

/** A score entry on a level: its score is a number (a cell that holds one). */
type FvLevelEntry = FvScoreEntry & { score: number };

/** A class's average on one column (classColumnAverage, getClassPointsAverage). */
interface FvColumnStats {
  pct: number;
  avg: number;
  mixed?: boolean;
}

// ── page-student ──

/** A level on the 1 to 4 confidence scale (CONFIDENCE_LABELS, CONFIDENCE_COLORS). */
type ConfLevel = 1 | 2 | 3 | 4;

/** ReportScores.scoped as the print files call it: it hands back a function that takes what `fn` takes and returns what it returns. */
type ReportScoped = typeof ReportScores & { scoped<F>(surface: string, fn: F): F };
/** PrintBox.bind, which teacher/print-box-bind.ts adds to PrintBox when it loads. */
type PrintBoxBind = typeof PrintBox & { bind(overlay: HTMLElement, handlers: Record<string, unknown>): () => void };
