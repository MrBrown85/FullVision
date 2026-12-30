// Shapes shared by the files of strict-labels batch L0-06.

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

/** A module (folder of assessments) as the Assignments page keeps it (getModules). */
export interface ModuleRow {
  id: string;
  name: string;
  color?: string;
  sortOrder?: number;
  created?: string;
}

/** Something that may scroll into view: an element, or a stand-in without the browser's methods. */
export interface ScrollTarget {
  isConnected: boolean;
  parentElement: HTMLElement | null;
  scrollIntoView?: (opts?: ScrollIntoViewOptions) => void;
  getBoundingClientRect?: () => DOMRect;
}
