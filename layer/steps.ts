// The steps to undo and redo in each class, newest first.
import type { Back } from './back.ts';
import type { ClassId } from './ids.ts';
import type { Cell } from './work.ts';

const KEPT = 50;

export interface Step {
  readonly classId: ClassId;
  /** Where it was made. */
  readonly cells: readonly Cell[];
  /** The changes it is made of, oldest first: a comment typed in bits is several. */
  readonly changes: readonly string[];
  /** Changed a score. While its cells are Missing or Excused it waits its turn, and so do those before it. */
  readonly isScore: boolean;
  /** The one comment box it was typed in. */
  readonly box: string | null;
  /** How many steps there had been, with this one. */
  readonly at: number;
}
type BackFrom = (made: Pick<Step, 'classId' | 'cells'>, ids: readonly string[]) => Back;
interface Kept {
  readonly step: Step;
  readonly back: Back;
}

export class Steps {
  readonly #backFrom: BackFrom;
  readonly #isLocked: (classId: ClassId, cell: Cell) => boolean;
  #done: readonly Kept[] = [];
  #undone: readonly Kept[] = [];
  #count = 0;
  #begun = 0;

  constructor(backFrom: BackFrom, isLocked: (classId: ClassId, cell: Cell) => boolean) {
    this.#backFrom = backFrom;
    this.#isLocked = isLocked;
  }

  /** Marks where a page over another begins, for undo and redo to stop at. */
  begin(): number {
    this.#begun = this.#count;
    return this.#begun;
  }

  /** Keeps a press as a step. `make` makes its change. Typing on in the same comment box goes on with the same step. */
  add({ classId, box, ...made }: Omit<Step, 'changes' | 'at'>, make: () => string): string {
    this.#undone = this.#undone.filter(({ step }) => step.classId !== classId);
    const last = this.#lastOf(this.#done, classId, this.#begun);
    const goesOn = last && box !== null && last.step.box === box && last.back.stands();
    const change = make();
    if (goesOn) {
      const on = this.#keep({ ...last.step, changes: [...last.step.changes, change] });
      this.#done = this.#done.map(kept => (kept === last ? on : kept));
      return change;
    }
    this.#count += 1;
    this.#done = [...this.#done, this.#keep({ classId, box, ...made, changes: [change], at: this.#count })].slice(
      -KEPT,
    );
    return change;
  }

  /** Takes back this class's last step made after `since`. Null: there is none, it waits, or newer work replaced it. */
  undo(classId: ClassId, since: number): Step | null {
    const last = this.#lastOf(this.#done, classId, since);
    if (!last || this.#waits(last.step)) return null;
    this.#done = this.#done.filter(kept => kept !== last);
    if (!last.back.stands()) return null;
    this.#undone = [...this.#undone, this.#turned(last)];
    return last.step;
  }

  redo(classId: ClassId, since: number): Step | null {
    const last = this.#lastOf(this.#undone, classId, since);
    if (!last || this.#waits(last.step)) return null;
    this.#undone = this.#undone.filter(kept => kept !== last);
    if (!last.back.stands()) return null;
    this.#done = [...this.#done, this.#turned(last)];
    return last.step;
  }

  #keep = (step: Step): Kept => ({ step, back: this.#backFrom(step, step.changes) });

  /** Takes a step back. What did that is the same step, the other way round. */
  #turned = ({ step, back }: Kept): Kept => this.#keep({ ...step, changes: back.turn() });

  #lastOf = (list: readonly Kept[], classId: ClassId, since: number): Kept | undefined =>
    list.filter(({ step }) => step.classId === classId && step.at > since).at(-1);

  #waits = ({ isScore, classId, cells }: Step): boolean =>
    isScore && cells.every(cell => this.#isLocked(classId, cell));
}
