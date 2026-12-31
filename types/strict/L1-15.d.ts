// Shapes shared by the strict batch L1-15 files. Types only.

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
