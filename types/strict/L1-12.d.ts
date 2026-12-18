// Shapes for teacher/cm-competency-edit.ts and teacher/cm-competency-cards.ts (Class Settings' competency cards)
// and teacher/assign-rubric-editor.ts (the Assignments rubric editor). Types only; no running code reads this file.

type CmState = import('../../teacher/dash-class-manager.ts').CmState;

/** An open "Write Your Own" Levels form on a competency card: what the teacher typed, and what each field was filled with. */
export interface CmLevelsForm {
  drafts: Record<string, string>;
  base: Record<string, string>;
}

/** A competency's card as the edit handlers find it: a fresh copy of the learning map, the card's section and its one tag. */
export interface CmStdEntry {
  map: FvLearningMap;
  sec: FvSection;
  tag: FvTag;
}

/** What teacher/cm-competency-edit.ts is handed by DashClassManager (configure), in several calls. */
export interface CmCompEditHandover {
  _cmFloatOverScroll: (menu: HTMLElement, btn: HTMLElement) => void;
  _cmLevelsEdit: Record<string, CmLevelsForm>;
  _cmWordingEdit: Record<string, boolean>;
  renderClassManager: () => void;
  state: CmState;
  _cmRemoveMessage: (cid: string, secIds: string[], lead: string) => string;
  _currentId: (kind: string, id: string) => string;
}

/** What teacher/cm-competency-cards.ts is handed by DashClassManager (configure), in several calls. */
export interface CmCompCardsHandover {
  CM_GROUP_COLORS: string[];
  _UUID_RE_CM: RegExp;
  _cmCloseStdMenus: () => boolean;
  _cmLevelsHtml: (sec: FvSection, tag: FvTag | null | undefined) => string;
  _cmRenderStdSelectRow: (sec: FvSection) => string;
  _cmRenderWithScroll: () => void;
  _cmWordingEdit: Record<string, boolean>;
  /** A drop of a class list reads like Choose File: the dropped file and an empty value stand in for the input. */
  cmHandleCSV(input: { files: ArrayLike<File> | null; value: string }): void;
  cmIcanMove: (secId: string, from: number, to: number) => void;
  renderClassManager: () => void;
  state: CmState;
  _addDocListener: {
    <K extends keyof DocumentEventMap>(
      type: K,
      handler: (e: DocumentEventMap[K]) => void,
      options?: boolean | AddEventListenerOptions,
    ): void;
    (type: string, handler: (e: Event) => void, options?: boolean | AddEventListenerOptions): void;
  };
  _currentId: (kind: string, id: string) => string;
}

/** Where a bank competency sits: its course and the Ministry headings above it (CmState says `path: string`, but the code builds an array). */
export type CmBankPlaces = Record<string, { course: string; path: string[] }>;

/** A rubric the Assignments editor is writing: the saved rubric's shape, with the fields the editor always sets. */
export interface RubricEditorDraft extends FvRubric {
  name: string;
  style: string;
  criteria: FvCriterion[];
  created?: string;
  _isNew?: boolean;
  _forForm?: boolean;
}

/** The Blank Rubric card's state (assign-blank-rubric.js _blankState): the draft, what it looked like when it opened, and where it is shown. */
export interface RubricEditorBlank {
  draft: RubricEditorDraft;
  touched: boolean;
  orig: string;
  host?: string;
  isNew?: boolean;
  forForm?: boolean;
  /** The criterion (its id) or 'overall' whose comments are open (rubric-comment-lines.ts). */
  cmOpen?: string | null;
}

/** The Assignments page's state as assign-rubric-editor.js reads it: the blank rubric card and the rubric being edited are typed. */
export type RubricEditorPageState = Omit<
  AssignPageState,
  '_blank' | '_formBlank' | '_rubricBefore' | '_editingRubric'
> & {
  _blank: RubricEditorBlank | null;
  _formBlank: RubricEditorBlank | null;
  _rubricBefore: FvRubric | null;
  _editingRubric: RubricEditorDraft | null;
};

/** What teacher/assign-rubric-editor.ts is handed by PageAssignments (configure). */
export interface RubricEditorHandover {
  _blankCardHtml: (cid: string, inPlace: boolean) => string;
  _blankSizeCells: () => void;
  _blankState: (draft: RubricEditorDraft, touched: boolean) => RubricEditorBlank;
  _newBlankDraft: () => RubricEditorDraft;
  _renderRubricView: () => void;
  _useRubricInForm: (rid: string, confirmed?: boolean) => void;
  _whenWordingLoaded: () => void;
  pageState: RubricEditorPageState;
  render: () => void;
  saveRubricEdit: (givenName: string) => void;
  setScoreMode: (mode: string) => void;
  showNewForm: () => void;
  openCopyIn: (cid: string, aid: string) => void;
}
