// One press as it is put together: the edits so far, and how the marks look with them.
import { markKey } from './change.ts';
import type { MarkEdit, MarkState } from './change.ts';
import type { Cell } from './work.ts';
import { layEdit, movesIt } from './view.ts';

export class Press {
  readonly edits: MarkEdit[] = [];
  /** Whether a teacher would see anything different. */
  hasMoved = false;
  readonly #before: (key: string) => MarkState;
  readonly #now = new Map<string, MarkState>();

  constructor(before: (key: string) => MarkState) {
    this.#before = before;
  }

  read(cell: Cell): MarkState {
    const key = markKey(cell);
    return this.#now.get(key) ?? this.#before(key);
  }

  put(edit: MarkEdit): void {
    const mark = this.read(edit);
    this.hasMoved ||= movesIt(mark, edit);
    this.#now.set(markKey(edit), layEdit(mark, edit));
    this.edits.push(edit);
  }
}
