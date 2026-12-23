// Taking back what was just done to a class's scores, newest first, and doing it again: a score typed or cleared, or
// blank cells marked.
import { kept } from './changes.ts';
import type { ChangeId, ClassId } from './ids.ts';
import { toChangeId } from './ids.ts';
import type { RowCell } from './typed.ts';

/** What was taken back. */
export interface Undone {
  /** Where, when it was one cell. */
  readonly cell: RowCell | null;
}

interface Change extends Undone {
  readonly classId: ClassId;
  /** False once something else has changed the same cells: the newer work stays. */
  readonly stands: () => boolean;
  /** True while its cell is Missing or Excused, which takes no score: it waits its turn, and so do those before it. */
  readonly isHeld?: () => boolean;
  /** Answers with the way to do it again, which says whether it did. */
  readonly takeBack: () => () => boolean;
  /** Names what a menu can also take back by itself (forget). */
  readonly key?: string;
}

const KEPT = 50;
const done: { readonly id: ChangeId; readonly change: Change }[] = [];
let undone: { readonly change: Change; readonly again: () => boolean }[] = [];
let count = 0;

/** Keeps a change to take back. Nothing taken back before it can be done again. */
export function remember(change: Change): void {
  undone = undone.filter(each => each.change.classId !== change.classId);
  count += 1;
  done.push({ id: toChangeId(`change-${count}`), change });
  if (done.length > KEPT) done.shift();
}

/** Drops one change: a newer one takes back both. */
export function dropChange(id: ChangeId): void {
  done.splice(0, done.length, ...done.filter(each => each.id !== id));
}

/** Drops the changes with this key: the menu that made them has just taken them back. */
export function forget(key: string): void {
  undone = undone.filter(({ change }) => change.key !== key);
  done.splice(0, done.length, ...done.filter(({ change }) => change.key !== key));
}

function undoAt(at: number): Undone | null {
  const last = done[at];
  if (!last || last.change.isHeld?.()) return null;
  done.splice(at, 1);
  if (!last.change.stands()) return null;
  undone.push({ change: last.change, again: last.change.takeBack() });
  return { cell: last.change.cell };
}

/** The last change made in this class, to offer it back by name. Null when there is none. */
export const lastChange = (classId: ClassId): ChangeId | null =>
  done.filter(({ change }) => change.classId === classId).at(-1)?.id ?? null;

/** Whether a change can still be taken back. */
export const canUndo = kept((id: ChangeId): boolean =>
  done.some(each => each.id === id && !each.change.isHeld?.() && each.change.stands()),
);

/** Takes back the last change in this class. Null when there is none, or when the cells have changed since. */
export const undoLast = (classId: ClassId): Undone | null =>
  undoAt(done.map(({ change }) => change.classId === classId).lastIndexOf(true));

/** Takes back one change. */
export const undoChange = (id: ChangeId): Undone | null => undoAt(done.findIndex(each => each.id === id));

/** Does again what the last undo in this class took back. Null when there is none, or when the cells have changed since. */
export function redoLast(classId: ClassId): Undone | null {
  const last = undone.filter(({ change }) => change.classId === classId).at(-1);
  if (!last || last.change.isHeld?.()) return null;
  const others = undone.filter(each => each !== last);
  const isDone = last.again();
  undone = others; // doing it again is remembered, which is no new change
  return isDone ? { cell: last.change.cell } : null;
}
