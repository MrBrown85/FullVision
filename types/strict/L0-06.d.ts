// Shapes shared by the files of strict-labels batch L0-06.

/** One row read from a roster file (teacher/cm-guardians.js GRow), as the Import Roster helpers see it. */
export interface RosterImportRow {
  firstName?: string;
  lastName?: string;
  preferred?: string;
  pronouns?: string;
  studentNumber?: string;
  dateOfBirth?: string;
  email?: string;
  gender?: string;
  designations?: string[];
  parentEmails?: string[];
  line?: number;
  /** Set (not enumerable) by CmImportPronouns.suggest when the pronouns came from the Gender column. */
  pronounsFromGender?: boolean;
  [field: string]: string | string[] | number | boolean | undefined;
}

/** One sentence's habits in a comment's habit plan: the slot it fills and the habit keys it names. */
export interface HabitPart {
  slot: string;
  keys: string[];
}

/** The teacher's Work Habits switches kept with a comment (draft_meta.habit_choice). */
export interface HabitChoice {
  on: string[];
  off: string[];
}

/** The bank's habit plan after the teacher's choice: lead and more sentences, extra parts, the help habits. */
export interface HabitPlan {
  lead: HabitPart | null;
  more: HabitPart | null;
  extra?: HabitPart[];
  help: string[];
  ie: string[];
}

/** A drag event as the Assignments handlers use it: a delegated listener's, with its element and its data. */
export type DragEv = DragEvent & { target: HTMLElement; dataTransfer: DataTransfer };

/** What AssignModules asks the Assignments page for (configure). */
export interface AssignModulesHandover {
  MODULE_COLORS: string[];
  pageState: AssignPageState;
  render: () => void;
  _saveClosedModules: () => void;
  sortAssessmentsForList: (arr: FvAssessment[]) => FvAssessment[];
}

/** What AssignFocus asks the Assignments page for (configure). */
export interface AssignFocusHandover {
  pageState: AssignPageState;
  render: () => void;
  _graderAid: (el: HTMLElement | null) => string | null;
  _graderHideCaughtUp: () => void;
  _graderQueueStep: (dir: number) => boolean;
  _graderRoot: (aid: string | null) => HTMLElement | null;
  _graderStepGroup: (dir: number) => boolean;
  _graderStepShown: (dir: number) => boolean;
  kbFocusCell: (el: HTMLElement | null) => void;
}

/** The Assignments page's state with the grader dialog's state in the one field AssignFocus reads it from. */
export type FocusPageState = Omit<AssignPageState, '_grader'> & { _grader: GraderState | null };

/** A module (folder of assessments) as the Assignments page keeps it (getModules). */
export interface ModuleRow {
  id: string;
  name: string;
  color?: string;
  sortOrder?: number;
  created?: string;
}

/** What the grader's focused control was, so the next student's view can focus the same one (AssignFocus). */
export type FocusMemo =
  { aid: string; sel: string; points?: undefined } | { aid: string; points: true; sel?: undefined };

/** Something that may scroll into view: an element, or a stand-in without the browser's methods. */
export interface ScrollTarget {
  isConnected: boolean;
  parentElement: HTMLElement | null;
  scrollIntoView?: (opts?: ScrollIntoViewOptions) => void;
  getBoundingClientRect?: () => DOMRect;
}

/** A dragleave or drop: a drag event whose related target is a node. */
export type DragLeaveEv = DragEv & { relatedTarget: Node | null };
/** A delegated mouseover or mouseout. */
export type MouseEv = MouseEvent & { target: HTMLElement; relatedTarget: Node | null };
/** A delegated pointerdown. */
export type PointerEv = PointerEvent & { target: HTMLElement };
/** A delegated focusin on a box. */
export type BoxFocusEv = FocusEvent & { target: HTMLInputElement | HTMLTextAreaElement };

/** What AssignDragEvents asks the Assignments page for (configure). */
export interface AssignDragEventsHandover {
  AC: typeof import('../../teacher/assign-collab.js').AssignCollab;
  _canStack: (dragId: string, targetId: string) => boolean;
  _clearDropMarker: () => void;
  _clearMergeState: () => void;
  _hasNameTip: (label: HTMLElement) => boolean;
  _hideChipTip: () => void;
  _queueNameTip: (label: HTMLElement) => void;
  _setDropMarker: (card: HTMLElement, after: boolean) => void;
  _showChipTip: (chip: HTMLElement) => void;
  mergeToNewModule: (draggedId: string, targetId: string) => void;
  onAssessDragEnd: () => void;
  onAssessDragStart: (event: DragEv, assessId: string) => void;
  onFolderDrop: (event: DragEv, targetModuleId: string) => void;
  onModuleDragEnd: () => void;
  onModuleDragStart: (event: DragEv, moduleId: string) => void;
  onModuleDropZoneDrop: (event: DragEv, targetIndex: number) => void;
  pageState: AssignPageState;
  reorderAssessment: (dragId: string, targetId: string, after: boolean) => void;
  collabDragStart: (e: DragEv, sid: string, fromGroup: number) => void;
  collabDrop: (e: DragEv, toGroup: number) => void;
}
