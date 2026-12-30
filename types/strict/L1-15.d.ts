// Shapes shared by the strict batch L1-15 files. Types only.

/** A student read from a roster file (cm-roster-file.js); `line` is not enumerable. */
export interface RosterRow {
  firstName?: string;
  lastName?: string;
  preferred?: string;
  pronouns?: string;
  studentNumber?: string;
  dateOfBirth?: string;
  email?: string;
  designations?: string[];
  parentEmails: string[];
  line?: number;
  [field: string]: string | string[] | number | undefined;
}

/** A score kept with a withdrawn student (the device's copy). */
export interface WithdrawnScore {
  assessmentId: string;
  tagId: string;
  date?: string;
  score?: number | string | null;
  outOf?: number;
  mod?: unknown;
  comment?: string;
}

/** An observation kept with a withdrawn student. */
export interface WithdrawnObs {
  date?: string;
  created?: string;
  sentiment?: string;
  text?: string;
}

/** One entry of the withdrawn list (shared/data-withdrawn.ts). */
export interface WithdrawnEntry {
  student: FvStudent;
  withdrawnAt?: string;
  records?: { scores?: WithdrawnScore[]; observations?: WithdrawnObs[]; statuses?: Record<string, string> };
}

/** One comment kept in the bank, at a level (0 for the Overall Comment). */
export interface BankEntry {
  level: number;
  text: string;
  n?: number;
}

/** What the bank holds for a row now. */
export interface BankHeld {
  rubric: FvRubric | null;
  crit: FvCriterion | null;
  list: BankEntry[];
}

/** What the row shows now. */
export interface BankView {
  b: BankHeld;
  level: number;
  part: string;
  chips: BankEntry[];
  add: boolean;
  kept: boolean;
  show: boolean;
}

/** A form box the Factor field reads and writes: the stepper's input, or any element before it is known to be one. */
export type FactorBox = HTMLElement & { value?: string };
