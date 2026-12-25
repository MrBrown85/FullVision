// The rubric open in the Mac's editor window. It stays in the app's engine: the window says what was typed (New
// Assessment's rules), and whoever opened it saves it, the form or the Rubric Bank.
import type { ClassId } from './ids.ts';
import type { CopiedFrom } from './rubricSave.ts';
import type { WholeRubric } from './wholeRubric.ts';

export interface HeldRubric {
  readonly classId: ClassId;
  /** As it opened. */
  readonly was: WholeRubric;
  readonly now: WholeRubric;
  /** A copy, or a new one, which closing would lose though nothing was typed in it. */
  readonly isNew: boolean;
  /** What a copy was made from, so scores can follow it. */
  readonly from: CopiedFrom | null;
}

let held: HeldRubric | null = null;

export const heldRubric = (): HeldRubric | null => held;

export function holdRubric(rubric: HeldRubric | null): void {
  held = rubric;
}
