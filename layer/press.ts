// One press as it is put together: the edits so far, and how the marks look with them.
import { isWords, saying, wordsIn, wordsOn } from './alone.ts';
import type { Words } from './alone.ts';
import { isAlike, markKey, partKey } from './change.ts';
import type { Held, MarkEdit, MarkState } from './change.ts';
import type { Cell } from './work.ts';
import { layEdit } from './view.ts';

export class Press {
  readonly edits: MarkEdit[] = [];
  readonly #before: (key: string) => MarkState;
  readonly #now = new Map<string, MarkState>();

  constructor(before: (key: string) => MarkState) {
    this.#before = before;
  }

  /** Marks as they were, with only a note added. */
  readonly #noted = new Map<string, MarkState>();

  /** Whether a teacher would see anything different once it is done. */
  get hasMoved(): boolean {
    const partsOf = (mark: MarkState) => Object.values(mark.parts);
    const from = (key: string) => this.#noted.get(key) ?? this.#before(key);
    return [...this.#now].some(([key, mark]) => !isAlike(partsOf(mark), partsOf(from(key))));
  }

  /** Notes whose the words on a mark are. It changes none, and is no press of its own to undo. */
  note(edit: MarkEdit): void {
    const key = markKey(edit);
    this.#noted.set(key, layEdit(this.#noted.get(key) ?? this.#before(key), edit));
    this.put(edit);
  }

  read(cell: Cell): MarkState {
    const key = markKey(cell);
    return this.#now.get(key) ?? this.#before(key);
  }

  put(edit: MarkEdit): void {
    const mark = this.read(edit);
    this.#now.set(markKey(edit), layEdit(mark, edit));
    this.edits.push(edit);
  }

  /** Changes the group's words in a comment, or the student's own, and leaves the other. */
  say({ student, work }: Cell, at: Held, words: Partial<Words>): void {
    const mark = this.read({ student, work });
    for (const held of saying(mark, at, { ...wordsOn(mark.parts, partKey(at)), ...words }))
      this.put({ ...held, student, work });
  }

  /** Gives a student what is their group's. Whatever puts one student's mark on another comes through here (a grade, Undo,
      Redo, Back to Group Grade), and `held` is read with `asGroups` or typed for the group: so words for one student never
      reach another, and never go under what a group is given. */
  share(to: Cell, held: Held): void {
    if (isWords(held)) this.say(to, held, { groups: wordsIn(held.put) });
    else this.put({ ...held, student: to.student, work: to.work });
  }
}
