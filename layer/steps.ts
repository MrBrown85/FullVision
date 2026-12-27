// The steps to undo and redo in each class, newest first.
import type { Changes } from './changes.ts';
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

export class Steps {
  readonly #changes: Changes;
  readonly #isLocked: (classId: ClassId, cell: Cell) => boolean;
  #done: readonly Step[] = [];
  #undone: readonly Step[] = [];
  #count = 0;
  #begun = 0;

  constructor(changes: Changes, isLocked: (classId: ClassId, cell: Cell) => boolean) {
    this.#changes = changes;
    this.#isLocked = isLocked;
  }

  /** Marks where a page over another begins, for undo and redo to stop at. */
  begin(): number {
    this.#begun = this.#count;
    return this.#begun;
  }

  /** Keeps a press as a step. `make` makes its change. Typing on in the same comment box goes on with the same step. */
  add({ classId, box, ...made }: Omit<Step, 'changes' | 'at'>, make: () => string): string {
    this.#undone = this.#undone.filter(step => step.classId !== classId);
    const last = this.#lastOf(this.#done, classId, this.#begun);
    const goesOn = last && box !== null && last.box === box && this.#stands(last);
    const change = make();
    if (goesOn) {
      this.#done = this.#done.map(step => (step === last ? { ...step, changes: [...step.changes, change] } : step));
      return change;
    }
    this.#count += 1;
    this.#done = [...this.#done, { classId, box, ...made, changes: [change], at: this.#count }].slice(-KEPT);
    return change;
  }

  /** Takes back this class's last step made after `since`. Null: there is none, it waits, or newer work replaced it. */
  undo(classId: ClassId, since: number): Step | null {
    const step = this.#lastOf(this.#done, classId, since);
    if (!step || this.#waits(step)) return null;
    this.#done = this.#done.filter(each => each !== step);
    if (!this.#stands(step)) return null;
    this.#undone = [...this.#undone, this.#turnBack(step)];
    return step;
  }

  redo(classId: ClassId, since: number): Step | null {
    const step = this.#lastOf(this.#undone, classId, since);
    if (!step || this.#waits(step)) return null;
    this.#undone = this.#undone.filter(each => each !== step);
    if (!this.#stands(step)) return null;
    this.#done = [...this.#done, this.#turnBack(step)];
    return step;
  }

  /** Undoes each of its changes, newest first. What did that is the same step, the other way round. */
  #turnBack(step: Step): Step {
    return { ...step, changes: [...step.changes].reverse().flatMap(id => this.#changes.undo(id) ?? []) };
  }

  #lastOf = (steps: readonly Step[], classId: ClassId, since: number): Step | undefined =>
    steps.filter(step => step.classId === classId && step.at > since).at(-1);

  #stands = (step: Step): boolean => this.#changes.stands(step.changes.at(-1) ?? '');

  #waits = ({ isScore, classId, cells }: Step): boolean =>
    isScore && cells.every(cell => this.#isLocked(classId, cell));
}
